-- 17.12 התראה באתר הניהול על דיווח שלא שותף בוואטסאפ (גרסת ניסיון)
-- האפליקציה רושמת כאן מתי הטכנאי שיתף את ה-PDF (או לחץ "העתק הודעה" באנדרואיד).
-- בארונית + הפעלה כל קובץ נרשם בנפרד (part = 'ארון' / 'הפעלה'); בשאר הדיווחים part = 'דוח'.
-- להריץ פעם אחת ב-Supabase → SQL Editor. אפשר להריץ שוב בלי נזק.

create table if not exists public.report_shares (
  id         bigserial primary key,
  report_id  text not null,
  part       text not null default 'דוח',
  via        text,                                   -- share / copy
  user_id    uuid default auth.uid(),
  shared_at  timestamptz not null default now(),
  unique (report_id, part)
);
create index if not exists report_shares_rid_idx on public.report_shares (report_id);

alter table public.report_shares enable row level security;

-- טכנאי רושם שיתוף רק בשם עצמו; רואה רק את שלו
drop policy if exists "shares insert own" on public.report_shares;
create policy "shares insert own" on public.report_shares for insert to authenticated
  with check (user_id = auth.uid());
drop policy if exists "shares read" on public.report_shares;
create policy "shares read" on public.report_shares for select to authenticated
  using (user_id = auth.uid() or public.hot_tasks_staff());

grant select, insert on public.report_shares to authenticated;
grant usage, select on sequence public.report_shares_id_seq to authenticated;
revoke all on public.report_shares from anon;

-- רק דיווחים מגרסת אפליקציה שיודעת לסמן שיתוף (2026.12.17-2 ומעלה) נבדקים – ישנים לא מסומנים כ"לא שותף"
create or replace function public.share_ver_ok(v text) returns boolean
language sql immutable as $$
  select coalesce((
    select (m[1]::bigint * 100000000 + m[2]::bigint * 1000000 + m[3]::bigint * 10000 + m[4]::bigint) >= 202612170002
      from regexp_match(coalesce(v, ''), '^(\d+)\.(\d+)\.(\d+)-(\d+)$') m
  ), false);
$$;

-- סיכום הערב: שורה נוספת "📵 X דיווחים לא שותפו בוואטסאפ" (רק כשיש כאלה)
create or replace function public.evening_summary_build()
returns table (title text, body text)
language plpgsql security definer set search_path = public as $$
declare
  today text := to_char((now() at time zone 'Asia/Jerusalem')::date, 'YYYY-MM-DD');
  day_start timestamptz := ((now() at time zone 'Asia/Jerusalem')::date)::timestamp at time zone 'Asia/Jerusalem';
  n_today int; n_techs int; n_pend int; n_rej int; n_err int := 0; n_unsh int := 0; by_co text;
  lines text[] := '{}';
begin
  -- כל הדיווחים האמיתיים (לא "בדיקה"); מספר דיווח שנשלח כמה פעמים נספר פעם אחת
  create temp table if not exists es_live (rid text, st text, dt text, co text, tech text, d jsonb) on commit drop;
  truncate es_live;
  insert into es_live
    select distinct on (r.report_id::text)
           r.report_id::text, nullif(r.approval_status::text, ''), r.date::text,
           nullif(btrim(r.company::text), ''), nullif(btrim(r.contractor_name::text), ''), public.ms_safe_json(r.details::text)
      from public.reports r
     order by r.report_id::text, r.id desc;
  delete from es_live where d -> 'test' = 'true'::jsonb;

  -- "היום" = תאריך הביצוע של היום
  select count(*), count(distinct tech) into n_today, n_techs from es_live where left(dt, 10) = today;
  select string_agg(co || ' ' || n, ' · ' order by n desc, co) into by_co
    from (select coalesce(co, 'אחר') as co, count(*) as n from es_live where left(dt, 10) = today group by 1) x;
  select count(*) into n_pend from es_live where st is null;
  select count(*) into n_rej  from es_live where st = 'rejected';
  begin
    execute 'select count(*) from public.app_errors where created_at >= $1' into n_err using day_start;
  exception when undefined_table then n_err := 0;
  end;

  if n_today = 0 then
    lines := lines || '📋 לא נכנסו דיווחים עם תאריך של היום'::text;
  else
    lines := lines || ('📋 ' || n_today || ' דיווחים היום · ' || n_techs || case when n_techs = 1 then ' טכנאי' else ' טכנאים' end);
    lines := lines || ('🏢 ' || by_co);
  end if;
  lines := lines || ('⏳ ' || n_pend || ' ממתינים לאישור');
  if n_rej > 0 then lines := lines || ('🔁 ' || n_rej || ' הוחזרו לתיקון ועוד לא תוקנו'); end if;
  if n_err > 0 then lines := lines || ('🐞 ' || n_err || ' שגיאות באפליקציה היום'); end if;
  -- 17.12: דיווחים שנשלחו מגרסת אפליקציה שיודעת לסמן שיתוף, לפני יותר משעה, ולא שותפו בכלל
  begin
    select count(distinct e.rid) into n_unsh
      from es_live e join public.reports r0 on r0.report_id::text = e.rid
     where public.share_ver_ok(e.d -> 'raw' ->> 'appv')
       and r0.created_at < now() - interval '1 hour'
       and r0.created_at >= now() - interval '14 days'
       and not exists (select 1 from public.report_shares s where s.report_id = e.rid);
  exception when others then n_unsh := 0;
  end;
  if n_unsh > 0 then lines := lines || ('📵 ' || n_unsh || ' דיווחים לא שותפו בוואטסאפ'); end if;

  return query select
    ('🌇 סיכום יום · ' || n_today || ' דיווחים')::text,
    array_to_string(lines, E'\n');
end $$;
revoke all on function public.evening_summary_build() from public, anon, authenticated;

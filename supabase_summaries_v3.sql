-- !! 28.12 קובץ ישן, כבר הורץ. לא להריץ שוב: הוא יבטל שינויים חדשים יותר. הקובץ העדכני: supabase_evening_1930.sql
-- (להקמה מחדש מאפס בלבד: מוחקים את שלוש השורות הבאות, ומריצים אחר כך את הקובץ העדכני)
do $$ begin
  raise exception 'קובץ ישן – לא הורץ ולא שונה כלום. הקובץ העדכני: supabase_evening_1930.sql';
end $$;

-- סיכום בוקר + סיכום ערב (18:00) – גרסה 3.
-- מריצים פעם אחת: SQL Editor → מדביקים → Run. מותר להריץ שוב – בטוח.
-- לפני כן: מעדכנים את הפונקציה send-push לקוד החדש (supabase/send-push.ts) ולוחצים Deploy.
-- לא משנה ולא מוחק דיווחים. ההתראות נשלחות רק לאבי (avi@tiecom.co.il).
--
-- מה חדש:
--  1. אבטחה: עד עכשיו כל מי שמחזיק את המפתח הציבורי יכול היה להפעיל את סיכום הבוקר מבחוץ
--     (לראות את המספרים בסיכום, ולחסום את הסיכום האמיתי ל-3 שעות). מעכשיו המשימה המתוזמנת שולחת
--     קוד סודי שנוצר ונשמר רק בתוך מסד הנתונים, ובלעדיו הפונקציה לא מחזירה כלום.
--  2. סיכום ערב: א׳–ה׳ ב-18:00 – מה דווח היום, לפי חברה, כמה טכנאים דיווחו, ומה עוד פתוח.
-- דורש שהקובץ supabase_morning_summary_v2.sql כבר הורץ.

do $$ begin
  if to_regprocedure('public.morning_summary_build()') is null then
    raise exception 'קודם צריך להריץ את supabase_morning_summary_v2.sql ורק אחר כך את הקובץ הזה';
  end if;
end $$;

-- ===== קוד סודי למשימות המתוזמנות (נשמר רק כאן, אין גישה מבחוץ) =====
create table if not exists public.summary_cron_secret (id int primary key default 1 check (id = 1), token text not null);
alter table public.summary_cron_secret enable row level security;
revoke all on public.summary_cron_secret from public, anon, authenticated;
insert into public.summary_cron_secret (id, token)
  values (1, replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
  on conflict (id) do nothing;

create or replace function public.summary_token_ok(p_token text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(p_token, '') <> '' and exists (select 1 from public.summary_cron_secret s where s.id = 1 and s.token = p_token)
$$;
revoke all on function public.summary_token_ok(text) from public, anon, authenticated;

-- ===== סיכום בוקר – אותו תוכן כמו בגרסה 2, רק עם הקוד הסודי =====
drop function if exists public.morning_summary_targets();
create or replace function public.morning_summary_targets(p_token text)
returns table (t_endpoint text, t_p256dh text, t_auth text, title text, body text)
language plpgsql security definer set search_path = public as $$
declare ttl text; txt text; max_id bigint;
begin
  if not public.summary_token_ok(p_token) then return; end if;
  if exists (select 1 from public.morning_summary_log where sent_at > now() - interval '3 hours') then return; end if;
  select b.title, b.body into ttl, txt from public.morning_summary_build() b;
  select coalesce(max(id), 0) into max_id from public.reports;
  insert into public.morning_summary_log (last_report_id) values (max_id);
  return query
    select s.endpoint::text, s.p256dh::text, s.auth::text, ttl, txt
      from public.push_subscriptions s
      join auth.users u on u.id = s.user_id
     where lower(u.email) = 'avi@tiecom.co.il';
end $$;
revoke all on function public.morning_summary_targets(text) from public;
grant execute on function public.morning_summary_targets(text) to anon, authenticated;

-- ===== סיכום ערב =====
create table if not exists public.evening_summary_log (id bigserial primary key, sent_at timestamptz not null default now());
alter table public.evening_summary_log enable row level security;
revoke all on public.evening_summary_log from anon, authenticated;

-- בונה את הכותרת והטקסט בלבד (בלי לשלוח ובלי לרשום ביומן)
create or replace function public.evening_summary_build()
returns table (title text, body text)
language plpgsql security definer set search_path = public as $$
declare
  today text := to_char((now() at time zone 'Asia/Jerusalem')::date, 'YYYY-MM-DD');
  day_start timestamptz := ((now() at time zone 'Asia/Jerusalem')::date)::timestamp at time zone 'Asia/Jerusalem';
  n_today int; n_techs int; n_pend int; n_rej int; n_err int := 0; by_co text;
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

  return query select
    ('🌇 סיכום יום · ' || n_today || ' דיווחים')::text,
    array_to_string(lines, E'\n');
end $$;
revoke all on function public.evening_summary_build() from public, anon, authenticated;

-- נקראת מהתזמון של הערב (דרך send-push): רק עם הקוד הסודי, רק לאבי, לכל היותר פעם ב-3 שעות
create or replace function public.evening_summary_targets(p_token text)
returns table (t_endpoint text, t_p256dh text, t_auth text, title text, body text)
language plpgsql security definer set search_path = public as $$
declare ttl text; txt text;
begin
  if not public.summary_token_ok(p_token) then return; end if;
  if exists (select 1 from public.evening_summary_log where sent_at > now() - interval '3 hours') then return; end if;
  select b.title, b.body into ttl, txt from public.evening_summary_build() b;
  insert into public.evening_summary_log default values;
  return query
    select s.endpoint::text, s.p256dh::text, s.auth::text, ttl, txt
      from public.push_subscriptions s
      join auth.users u on u.id = s.user_id
     where lower(u.email) = 'avi@tiecom.co.il';
end $$;
revoke all on function public.evening_summary_targets(text) from public;
grant execute on function public.evening_summary_targets(text) to anon, authenticated;

-- תצוגה מקדימה של סיכום הערב: select * from public.evening_summary_preview();
create or replace function public.evening_summary_preview()
returns table (title text, body text)
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin') then
    raise exception 'admin only';
  end if;
  return query select * from public.evening_summary_build();
end $$;
revoke all on function public.evening_summary_preview() from public, anon;
grant execute on function public.evening_summary_preview() to authenticated;

-- ===== תזמונים (שעון UTC: בחורף ישראל = UTC+2, בקיץ התראות יגיעו שעה מאוחר יותר) =====
-- הקוד הסודי נקרא מתוך הטבלה בזמן הריצה – הוא לא כתוב כאן ולא בשום קובץ.
select cron.unschedule(jobid) from cron.job where jobname in ('morning-summary', 'evening-summary');

-- סיכום בוקר: א׳–ה׳ 05:30 UTC = 07:30
select cron.schedule('morning-summary', '30 5 * * 0-4', $cron$
  select net.http_post(
    url := 'https://oisozmbfaebtqicleufm.supabase.co/functions/v1/send-push',
    headers := jsonb_build_object('Content-Type', 'application/json',
                 'apikey', 'sb_publishable_8F8GsbT_3oCguIchXRwe0A_zATL1KWA',
                 'Authorization', 'Bearer sb_publishable_8F8GsbT_3oCguIchXRwe0A_zATL1KWA'),
    body := jsonb_build_object('event', 'morning_summary', 'token', (select token from public.summary_cron_secret where id = 1)))
$cron$);

-- סיכום ערב: א׳–ה׳ 16:00 UTC = 18:00
select cron.schedule('evening-summary', '0 16 * * 0-4', $cron$
  select net.http_post(
    url := 'https://oisozmbfaebtqicleufm.supabase.co/functions/v1/send-push',
    headers := jsonb_build_object('Content-Type', 'application/json',
                 'apikey', 'sb_publishable_8F8GsbT_3oCguIchXRwe0A_zATL1KWA',
                 'Authorization', 'Bearer sb_publishable_8F8GsbT_3oCguIchXRwe0A_zATL1KWA'),
    body := jsonb_build_object('event', 'evening_summary', 'token', (select token from public.summary_cron_secret where id = 1)))
$cron$);

-- בדיקה מיידית (לא חובה): שולח עכשיו את סיכום הערב לטלפון של אבי
--   select net.http_post(url := 'https://oisozmbfaebtqicleufm.supabase.co/functions/v1/send-push',
--     headers := jsonb_build_object('Content-Type','application/json','apikey','sb_publishable_8F8GsbT_3oCguIchXRwe0A_zATL1KWA','Authorization','Bearer sb_publishable_8F8GsbT_3oCguIchXRwe0A_zATL1KWA'),
--     body := jsonb_build_object('event','evening_summary','token',(select token from public.summary_cron_secret where id = 1)));

-- !! 28.12 קובץ ישן, כבר הורץ. לא להריץ שוב: הוא יבטל שינויים חדשים יותר. הקובץ העדכני: supabase_evening_1930.sql
-- (להקמה מחדש מאפס בלבד: מוחקים את שלוש השורות הבאות, ומריצים אחר כך את הקובץ העדכני)
do $$ begin
  raise exception 'קובץ ישן – לא הורץ ולא שונה כלום. הקובץ העדכני: supabase_evening_1930.sql';
end $$;

-- סיכום בוקר – הרחבה (סבב 1): בדיקות בקרה נוספות בהתראה של הבוקר.
-- מריצים פעם אחת: SQL Editor → מדביקים → Run. מותר להריץ שוב – בטוח.
-- לא משנה ולא מוחק דיווחים. לא נוגע בתזמון (ממשיך א׳–ה׳ 07:30), לא בפונקציה send-push ולא בטכנאים.
-- ההתראה עדיין נשלחת רק לאבי, ולכל היותר פעם ב-3 שעות.
--
-- מה מופיע בהתראה (פריט שערכו 0 לא מוצג, חוץ מחדשים וממתינים):
--   📥 דיווחים חדשים מאז הסיכום הקודם
--   ⏳ ממתינים לאישור
--   🔁 הוחזרו לתיקון ועוד לא נשלחו מחדש
--   ⚠️ כפולים אפשריים שממתינים לאישור (חזית/עורף עם אותו מספר – לא נחשב כפול)
--   🏙️ ערים שלא ברשימה (30 יום, בלי ערים שכבר הוספת)
--   🐞 שגיאות באפליקציה מאז הסיכום הקודם
--   🧹 דיווחים שהתמונות שלהם יימחקו בימים הקרובים (נשמרו בשרת לפני 57+ ימים – ראו supabase_purge_60.sql)
--   💾 טרם נשמרו בשרת
-- דיווחי ניסיון ("בדיקה") לא נספרים בשום פריט.

-- המרה בטוחה ל-JSON (דיווח עם details פגום לא יפיל את הסיכום)
create or replace function public.ms_safe_json(t text) returns jsonb
language plpgsql immutable as $$
begin
  if t is null or t = '' then return null; end if;
  return t::jsonb;
exception when others then return null;
end $$;
revoke all on function public.ms_safe_json(text) from public, anon, authenticated;

-- נרמול שם עיר – זהה לאתר הניהול (גרשיים, מקפים, קריית/קרית, רווחים)
create or replace function public.ms_norm_city(t text) returns text
language sql immutable as $$
  select btrim(regexp_replace(replace(regexp_replace(regexp_replace(coalesce(t, ''), '[׳''’`"״]', '', 'g'), '[-–—־]', ' ', 'g'), 'קריית', 'קרית'), '\s+', ' ', 'g'))
$$;
revoke all on function public.ms_norm_city(text) from public, anon, authenticated;

-- בונה את הכותרת והטקסט בלבד (בלי לשלוח ובלי לרשום ביומן)
create or replace function public.morning_summary_build()
returns table (title text, body text)
language plpgsql security definer set search_path = public as $$
declare
  since timestamptz; last_id bigint;
  n_new int; n_pend int; n_nsrv int; n_rej int; n_dup int; n_city int := 0; n_err int := 0; n_purge int;
  d30 text := to_char((now() at time zone 'Asia/Jerusalem')::date - 30, 'YYYY-MM-DD');
  lines text[] := '{}'; n_issues int;
begin
  select l.sent_at, l.last_report_id into since, last_id from public.morning_summary_log l order by l.id desc limit 1;
  since := greatest(coalesce(since, now() - interval '1 day'), now() - interval '4 days');

  -- כל הדיווחים האמיתיים (לא "בדיקה"), עם details כ-JSON
  create temp table if not exists ms_live (id bigint, rid text, st text, city text, dt text, exp timestamptz, ph text, d jsonb) on commit drop;
  truncate ms_live;
  insert into ms_live
    -- כמו באתר: אם אותו מספר דיווח נשלח כמה פעמים (שורות כפולות בטבלה) – נספר פעם אחת, לפי השורה האחרונה
    select distinct on (r.report_id::text)
           r.id, r.report_id::text, nullif(r.approval_status::text, ''), r.city::text, r.date::text, r.exported_at, r.photos::text, public.ms_safe_json(r.details::text)
      from public.reports r
     order by r.report_id::text, r.id desc;
  delete from ms_live where d -> 'test' = 'true'::jsonb;

  if last_id is null then
    select count(*) into n_new from ms_live where left(dt, 10) >= to_char((now() at time zone 'Asia/Jerusalem')::date - 1, 'YYYY-MM-DD');
  else
    select count(*) into n_new from ms_live where id > last_id;
  end if;
  select count(*) into n_pend from ms_live where st is null;
  select count(*) into n_rej  from ms_live where st = 'rejected';
  select count(*) into n_nsrv from ms_live where exp is null;

  -- כפולים אפשריים: אותו מפתח (dupk), חוץ מארונית בחזית מול ארונית בעורף. נספרים רק אלה שממתינים לאישור.
  with sides as (
    select l.rid,
           (select btrim(x ->> 1) from jsonb_array_elements(case when jsonb_typeof(l.d -> 'lines') = 'array' then l.d -> 'lines' else '[]'::jsonb end) x
             where jsonb_typeof(x) = 'array' and coalesce(x ->> 0, '') like '%מיקום חיצוני%' and btrim(coalesce(x ->> 1, '')) in ('חזית', 'עורף') limit 1) as side
      from ms_live l
  ), keys as (
    select l.rid, l.st, s.side, k
      from ms_live l join sides s on s.rid = l.rid,
           jsonb_array_elements_text(case when jsonb_typeof(l.d -> 'dupk') = 'array' then l.d -> 'dupk' else '[]'::jsonb end) k
  )
  select count(distinct a.rid) into n_dup
    from keys a join keys b on b.k = a.k and b.rid <> a.rid
   where a.st is null
     and not (a.side is not null and b.side is not null and a.side <> b.side);

  -- ערים שלא ברשימה (30 יום), בלי ערים שמנהל כבר הוסיף (extra_cities – אם הטבלה קיימת)
  begin
    execute $q$
      select count(distinct public.ms_norm_city(l.city)) from ms_live l
       where l.d -> 'qa' ->> 'cityOff' = 'true' and coalesce(btrim(l.city), '') <> '' and left(l.dt, 10) >= $1
         and public.ms_norm_city(l.city) not in (select public.ms_norm_city(e.name) from public.extra_cities e)
    $q$ into n_city using d30;
  exception when undefined_table then
    select count(distinct public.ms_norm_city(l.city)) into n_city from ms_live l
     where l.d -> 'qa' ->> 'cityOff' = 'true' and coalesce(btrim(l.city), '') <> '' and left(l.dt, 10) >= d30;
  end;

  begin
    execute 'select count(*) from public.app_errors where created_at >= $1' into n_err using since;
  exception when undefined_table then n_err := 0;
  end;

  -- תמונות שיימחקו בקרוב: נשמר בשרת לפני 18+ ימים, יש תמונות ועוד לא נמחקו
  select count(*) into n_purge from ms_live
   where exp is not null and exp <= now() - interval '18 days'
     and coalesce(ph, '') not in ('', '[]', 'null', '""') and coalesce(ph, '') not like '%purged_at%';

  lines := lines || ('📥 ' || n_new || ' דיווחים חדשים');
  lines := lines || ('⏳ ' || n_pend || ' ממתינים לאישור');
  if n_rej   > 0 then lines := lines || ('🔁 ' || n_rej   || ' הוחזרו לתיקון ועוד לא תוקנו'); end if;
  if n_dup   > 0 then lines := lines || ('⚠️ ' || n_dup   || ' כפולים אפשריים'); end if;
  if n_city  > 0 then lines := lines || ('🏙️ ' || n_city  || case when n_city = 1 then ' עיר שלא ברשימה' else ' ערים שלא ברשימה' end); end if;
  if n_err   > 0 then lines := lines || ('🐞 ' || n_err   || ' שגיאות באפליקציה'); end if;
  if n_purge > 0 then lines := lines || ('🧹 ' || n_purge || ' דיווחים – התמונות יימחקו בקרוב'); end if;
  if n_nsrv  > 0 then lines := lines || ('💾 ' || n_nsrv  || ' טרם נשמרו בשרת'); end if;

  n_issues := (n_pend > 0)::int + (n_rej > 0)::int + (n_dup > 0)::int + (n_city > 0)::int + (n_err > 0)::int;
  return query select
    case when n_issues = 0 then '☀️ סיכום בוקר · הכול מטופל ✓' else '☀️ סיכום בוקר · ' || n_issues || ' נושאים לטיפול' end,
    array_to_string(lines, E'\n');
end $$;
revoke all on function public.morning_summary_build() from public, anon, authenticated;

-- נקראת מהתזמון של הבוקר (דרך send-push): שולחת רק לאבי, לכל היותר פעם ב-3 שעות
create or replace function public.morning_summary_targets()
returns table (t_endpoint text, t_p256dh text, t_auth text, title text, body text)
language plpgsql security definer set search_path = public as $$
declare ttl text; txt text; max_id bigint;
begin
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
revoke all on function public.morning_summary_targets() from public;
grant execute on function public.morning_summary_targets() to anon, authenticated;

-- תצוגה מקדימה: רואים מה היה נשלח עכשיו, בלי לשלוח ובלי לרשום. מריצים ב-SQL Editor:
--   select * from public.morning_summary_preview();
create or replace function public.morning_summary_preview()
returns table (title text, body text)
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin') then
    raise exception 'admin only';
  end if;
  return query select * from public.morning_summary_build();
end $$;
revoke all on function public.morning_summary_preview() from public, anon;
grant execute on function public.morning_summary_preview() to authenticated;

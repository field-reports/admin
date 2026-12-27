-- 28.12 בדיקה בלבד, לא משנה כלום: האם השרת מקבל היום דיווחים ותמונות בלי התחברות, ומי שולח ככה.
-- מריצים ב-Supabase: SQL Editor → מדביקים → Run, ושולחים לקלוד צילום של הטבלה.
with r as (select contractor_name, user_id, left(date::text, 10) as d from public.reports
            where left(date::text, 10) >= to_char(now() at time zone 'Asia/Jerusalem' - interval '30 days', 'YYYY-MM-DD'))
select 1 as "#", 'הגנת שורות על הדיווחים' as "בדיקה", case when c.relrowsecurity then 'פעילה' else 'כבויה' end as "תוצאה"
  from pg_class c where c.oid = 'public.reports'::regclass
union all
select 2, 'חוק ש' || case when schemaname = 'storage' then 'נוגע לקבצים' else 'נוגע לדיווחים' end || ' ופתוח גם בלי התחברות',
       policyname || ' · ' || cmd || ' · ' || coalesce(with_check, qual, '')
  from pg_policies
 where ((schemaname = 'public' and tablename = 'reports') or (schemaname = 'storage' and tablename = 'objects'))
   and permissive = 'PERMISSIVE' and roles && array['anon', 'public']::name[]
union all
select 3, 'דיווחים ב-30 הימים האחרונים בלי משתמש: ' || coalesce(contractor_name, 'בלי שם'), count(*) || ' · אחרון: ' || max(d)
  from r where user_id is null group by contractor_name
union all
select 4, 'סה״כ דיווחים ב-30 הימים האחרונים', count(*)::text from r
order by 1, 2;

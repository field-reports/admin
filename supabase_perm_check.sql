-- 31.12 בדיקת הרשאות של כל המערכת. קריאה בלבד: לא משנה, לא מוחק, ולא מציג דיווחים, שמות או סיסמאות.
-- מריצים ב-Supabase: SQL Editor → מדביקים → Run. מתקבלת תוצאה אחת ארוכה: לוחצים עליה, מעתיקים, ומדביקים לקלוד.
with t as (
  select c.oid, c.relname, c.relkind::text k, c.relrowsecurity rls, coalesce(c.reloptions::text, '') opt, greatest(c.reltuples, 0)::bigint n,
    (select string_agg(p, '') from unnest(array['SELECT','INSERT','UPDATE','DELETE']) p where has_table_privilege('anon', c.oid, p)) an,
    (select string_agg(p, '') from unnest(array['SELECT','INSERT','UPDATE','DELETE']) p where has_table_privilege('authenticated', c.oid, p)) au
  from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','p','v','m')
), txt as (
  select 1 o, relname s, 'T ' || relname || ' [' || k || '] rls=' || rls || ' ~' || n || ' anon=' || coalesce(replace(replace(replace(replace(an,'SELECT','S'),'INSERT','I'),'UPDATE','U'),'DELETE','D'), '-')
      || ' auth=' || coalesce(replace(replace(replace(replace(au,'SELECT','S'),'INSERT','I'),'UPDATE','U'),'DELETE','D'), '-') || case when k = 'v' then ' ' || opt else '' end l from t
  union all
  select 2, schemaname || tablename || policyname, 'P ' || schemaname || '.' || tablename || ' | ' || policyname || ' | ' || left(permissive, 1) || ' ' || cmd || ' ' || roles::text || ' | using: ' || coalesce(regexp_replace(qual, '\s+', ' ', 'g'), '-') || ' | check: ' || coalesce(regexp_replace(with_check, '\s+', ' ', 'g'), '-')
    from pg_policies where (schemaname = 'public' or (schemaname = 'storage' and tablename = 'objects')) and policyname not in ('villa wall')
  union all
  select 3, 'wall', 'W villa wall על ' || count(*) || ' טבלאות. בלי: ' || coalesce((select string_agg(relname, ', ' order by relname) from t where k in ('r','p') and relname not in (select tablename from pg_policies where schemaname = 'public' and policyname = 'villa wall')), '-') from pg_policies where schemaname = 'public' and policyname = 'villa wall'
  union all
  select 4, p.proname || p.oid, 'F ' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')' || case when p.prosecdef then ' definer' else '' end || case when has_function_privilege('anon', p.oid, 'EXECUTE') then ' ANON' else '' end || case when has_function_privilege('authenticated', p.oid, 'EXECUTE') then ' auth' else '' end
    || case when p.prosecdef and not coalesce(p.proconfig::text, '') like '%search_path%' then ' no-path' else '' end
    from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' and (p.prosecdef or has_function_privilege('anon', p.oid, 'EXECUTE')) and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
  union all
  select 5, id, 'B ' || id || case when public then ' ציבורי' else ' פרטי' end from storage.buckets
  union all
  select 6, 'x', 'E ' || case when exists (select 1 from pg_extension where extname = 'pg_cron') then 'pg_cron פעיל' else 'אין pg_cron' end
)
select string_agg(l, E'\n' order by o, s) as "להעתיק הכול ולהדביק לקלוד" from txt;

-- 31.12 בדיקת הרשאות, חלק 2. קריאה בלבד: מציג את הקוד של הפונקציות בשרת, כדי לראות מי מורשה להפעיל כל אחת.
-- לא מציג דיווחים, סיסמאות או קודים סודיים (רצף ארוך מוחלף ב-***).
-- מריצים ב-Supabase: SQL Editor → מדביקים → Run, לוחצים על התוצאה, מעתיקים הכול ומדביקים לקלוד.
with f as (
  select 1 o, p.proname s, '### ' || p.proname || E'\n' || regexp_replace(regexp_replace(pg_get_functiondef(p.oid), '[A-Za-z0-9+/=_\-]{40,}', '***', 'g'), '\n\s*\n', E'\n', 'g') l
    from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' and p.proname in ('my_role','mfa_ok','is_staff','my_contractor','jobs_staff','hot_tasks_staff','infra_staff','infra_can_delete','hot_day_staff','hot_day_can','push_admin_targets','summary_token_ok',
      'backup_reports','evening_summary_preview','morning_summary_preview','admin_confirm_user','admin_delete_user','admin_purge_deleted','admin_restore_report','admin_set_password','admin_storage_stats','contractor_complete_report','mt_caller_ok','villa_user_adopt','guard_protected_profile','handle_new_user','report_is_mt','pwreq_limit','reports_set_user')
  union all
  select 2, c.relname || t.tgname, 'TRG ' || c.relname || ' ' || t.tgname || ' → ' || p.proname || case when t.tgenabled = 'D' then ' (כבוי)' else '' end
    from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_proc p on p.oid = t.tgfoid where not t.tgisinternal and (c.relnamespace = 'public'::regnamespace or (c.relnamespace = 'auth'::regnamespace and c.relname = 'users'))
)
select string_agg(l, E'\n' order by o, s) as "להעתיק הכול ולהדביק לקלוד" from f;

-- 28.12 הגיבוי השבועי כולל את כל המערכת, ולא רק דיווחים, מיקומים ומפות.
-- נוספו: שיבוצים, טיוטות סידור עבודה, תקלות HOT, סגירות יום, משתמשים (בלי סיסמאות), הודעות, ערים שנוספו וסימוני שיתוף.
-- התזמון (מוצאי שבת 23:00), הכפתור "גבה עכשיו" ושמירת 8 השבועות לא משתנים. טבלה שלא קיימת – פשוט מדלגים עליה.
-- לא כלול: התמונות והקבצים עצמם. לא משנה נתונים קיימים.
-- מריצים פעם אחת ב-Supabase: SQL Editor → מדביקים → Run. מותר להריץ שוב.
create or replace function public.backup_reports(p_kind text default 'manual') returns integer
language plpgsql security definer set search_path = public as $$
declare
  n integer; nl integer := 0; j jsonb; t text;
  d jsonb := '{}'::jsonb;
begin
  -- מהאתר: רק מנהל מערכת. מהמשימה המתוזמנת (בלי משתמש) – מותר.
  if auth.uid() is not null and not exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin') then
    raise exception 'admin only';
  end if;
  foreach t in array array['saved_locations','infra_projects','infra_items','jobs','plan_drafts','hot_tasks','hot_day_closes',
                           'profiles','announcements','extra_cities','report_shares'] loop
    if to_regclass('public.' || t) is not null then
      execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from public.%I x', t) into j;
      d := d || jsonb_build_object(t, j);
      if t = 'saved_locations' then nl := jsonb_array_length(j); end if;
    end if;
  end loop;
  insert into public.reports_backups (kind, n_reports, n_locations, data)
  select coalesce(p_kind, 'manual'), count(*), nl,
         jsonb_build_object('reports', coalesce(jsonb_agg(to_jsonb(r) order by r.id), '[]'::jsonb)) || d
  from public.reports r
  returning n_reports into n;
  delete from public.reports_backups where created_at < now() - interval '56 days';
  return n;
end $$;
revoke all on function public.backup_reports(text) from public, anon;
grant execute on function public.backup_reports(text) to authenticated;

-- גיבוי ראשון עכשיו, ומה נכנס אליו
select public.backup_reports('manual');
select k as "טבלה", jsonb_array_length(b.data -> k) as "שורות"
  from (select data from public.reports_backups order by id desc limit 1) b, lateral jsonb_object_keys(b.data) k
 order by 2 desc;

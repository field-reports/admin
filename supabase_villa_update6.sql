-- 31.12 וילות, עדכון 6: מנהל יכול לשבץ עבודה לעצמו, לבדיקה
-- מריצים אחרי עדכון 5: SQL Editor → מדביקים → Run. מותר להריץ שוב. מחליף פונקציה אחת, לא נוגע בנתונים.
-- שיבוץ צוות ועריכה של עבודה אחת. מתעדכן רק מה שנשלח
create or replace function public.villa_job_edit(p_id uuid, p jsonb) returns boolean
language plpgsql security definer set search_path = public as $$
declare u uuid := nullif(p ->> 'user_id', '')::uuid;
begin
  if not public.villa_staff() then raise exception 'אין הרשאה'; end if;
  if u is not null and not exists (select 1 from public.profiles t where t.id = u and (t.role::text in ('villa', 'villa_mgr', 'villa_admin') and not t.villa_off or t.id = auth.uid())) then raise exception 'הצוות לא פעיל'; end if;
  if exists (select 1 from unnest(array[p ->> 'from', p ->> 'to']) v where v <> '' and v !~ '^\d\d:\d\d$') then raise exception 'שעה לא תקינה'; end if;
  update public.villa_jobs set
    user_id = case when p ? 'user_id' then u else user_id end, note = case when p ? 'note' then left(trim(coalesce(p ->> 'note', '')), 300) else note end,
    slot_from = case when p ? 'from' then coalesce(p ->> 'from', '') else slot_from end, slot_to = case when p ? 'to' then coalesce(p ->> 'to', '') else slot_to end,
    tech = case when p ? 'tech' then left(trim(coalesce(p ->> 'tech', '')), 80) else tech end, bezek = case when p ? 'bezek' then coalesce((p ->> 'bezek')::boolean, false) else bezek end, updated_at = now()
   where id = p_id;
  return found;
end $$;

revoke all on function public.villa_job_edit(uuid, jsonb) from public, anon;
grant execute on function public.villa_job_edit(uuid, jsonb) to authenticated;
select 'מוכן ✓' as "עדכון 6 – שיבוץ לעצמי";

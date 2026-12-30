-- 30.12 וילות, עדכון 3: גיא יכול למחוק משתמשי וילות
-- מריצים פעם אחת ב-Supabase: SQL Editor → מדביקים → Run. מותר להריץ שוב. ההרצה עצמה לא מוחקת אף משתמש. דורש את supabase_villa.sql.
-- מחיקת משתמש וילות. הדיווחים והתמונות שלו נשארים באתר. מנהל ראשי נמחק רק ע״י מנהל מערכת, ואף אחד לא מוחק את עצמו
create or replace function public.villa_user_delete(target uuid) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if target = auth.uid() then raise exception 'אי אפשר למחוק את עצמך'; end if;
  if not public.villa_can_touch(target) then raise exception 'אפשר למחוק רק משתמשי וילות'; end if;
  delete from public.profiles where profiles.id = target;
  delete from auth.users where users.id = target;
  return found;
end $$;
revoke all on function public.villa_user_delete(uuid) from public, anon;
grant execute on function public.villa_user_delete(uuid) to authenticated;
notify pgrst, 'reload schema';
select 'מוכן ✓' as "עדכון 3 – מחיקת משתמשים";

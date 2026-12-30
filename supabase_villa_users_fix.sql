-- 30.12 וילות: תיקון פתיחת משתמשים ע״י מנהל וילות ראשי.
-- הפונקציה create-villa-user יוצרת רק את החשבון; את התפקיד והשם קובע השרת כאן, אחרי אותה בדיקת הרשאה שהאתר משתמש בה.
-- מריצים פעם אחת ב-Supabase: SQL Editor → מדביקים → Run. מותר להריץ שוב. לא משנה משתמשים קיימים. דורש את supabase_villa.sql.
create or replace function public.villa_user_adopt(target uuid, p_role text, p_name text) returns boolean
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); em text; ok boolean := false; k integer; old_claims text := current_setting('request.jwt.claims', true);
begin
  if not public.villa_lead() then raise exception 'אין הרשאה לפתוח משתמשים'; end if;
  if p_role not in ('villa', 'villa_mgr') or length(trim(coalesce(p_name, ''))) = 0 then raise exception 'פרטי המשתמש לא תקינים'; end if;
  -- רק חשבון שנפתח עכשיו, דרך הפונקציה, ע״י אותו מנהל. את הסימון villa_by אפשר לכתוב רק מהשרת
  select u.email into em from auth.users u where u.id = target and u.raw_app_meta_data ->> 'villa_by' = me::text and u.created_at > now() - interval '10 minutes';
  if not found then raise exception 'אפשר להגדיר רק משתמש חדש של וילות'; end if;
  for k in 1..2 loop
    begin
      if k = 2 then perform set_config('request.jwt.claims', '{}', true); end if;    -- אם הגנה קיימת מתירה שינוי תפקיד רק למנהל מערכת: השינוי נרשם כפעולת שרת
      execute format('insert into public.profiles (id, email, role, full_name) values ($1, $2, %1$L, $3)
        on conflict (id) do update set role = excluded.role, full_name = excluded.full_name, contractor_name = null, villa_off = false', p_role) using target, em, left(trim(p_name), 80);
      select p.role::text = p_role into ok from public.profiles p where p.id = target;
    exception when others then
      if k = 2 then raise; end if;
      ok := false;
    end;
    exit when ok;
  end loop;
  perform set_config('request.jwt.claims', coalesce(nullif(old_claims, ''), '{}'), true);
  if not coalesce(ok, false) then raise exception 'הגדרת התפקיד לא נשמרה'; end if;
  return true;
end $$;
revoke all on function public.villa_user_adopt(uuid, text, text) from public, anon;
grant execute on function public.villa_user_adopt(uuid, text, text) to authenticated;
notify pgrst, 'reload schema';

-- סיכום: צריך להופיע "מוכן", ובשורה של גיא "וילות – מנהל ראשי"
select 'מוכן ✓' as "פתיחת משתמשים", coalesce((select string_agg(coalesce(p.full_name, p.email), ', ') from public.profiles p where p.role::text = 'villa_admin' and not p.villa_off), 'אין') as "מנהלי וילות ראשיים";

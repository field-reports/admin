-- 14.12 מנהל מחלקת תחזוקת HOT מנהל משתמשים – רק במחלקה שלו.
-- מנהל תחזוקה = תפקיד "מנהל" + מחלקה "תחזוקת HOT בלבד". הוא רואה ועורך רק טכנאי תחזוקה (מסומני פיילוט),
-- לא רואה את משתמשי האופטיקה, לא יכול לשנות תפקידים ולא יכול לגעת במנהלים. מנהל מערכת – הכל, כמו היום.
-- להריץ פעם אחת ב-Supabase → SQL Editor. אפשר להריץ שוב בלי נזק.

create or replace function public.mt_caller_ok() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid()
                 and (p.role = 'admin' or (p.role = 'manager' and p.dept = 'hotmt')));
$$;

-- רשימת משתמשי התחזוקה (טכנאים מסומני פיילוט + מנהלי תחזוקה)
create or replace function public.mt_list_users()
returns table (id uuid, email text, full_name text, contractor_name text, role text, lang text, hot_mt boolean, dept text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.mt_caller_ok() then raise exception 'אין הרשאה'; end if;
  return query
    select p.id, p.email::text, p.full_name::text, p.contractor_name::text, p.role::text, p.lang::text, p.hot_mt, p.dept::text
    from public.profiles p
    where p.hot_mt or p.dept = 'hotmt'
    order by p.created_at;
end $$;

-- עדכון טכנאי תחזוקה: שם, שם קבלן, שפה. רק טכנאים (קבלן) שמסומנים לתחזוקה – לא מנהלים, לא אופטיקה בלבד
create or replace function public.mt_update_user(target uuid, p_full_name text, p_contractor_name text, p_lang text)
returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not public.mt_caller_ok() then raise exception 'אין הרשאה'; end if;
  if not exists (select 1 from public.profiles p where p.id = target and p.hot_mt and p.role = 'contractor') then
    raise exception 'אפשר לערוך רק טכנאים של מחלקת התחזוקה';
  end if;
  update public.profiles
     set full_name = nullif(trim(p_full_name), ''),
         contractor_name = nullif(trim(p_contractor_name), ''),
         lang = case when p_lang = 'ru' then 'ru' else 'he' end
   where id = target;
  return true;
end $$;

-- הוצאת טכנאי ממחלקת התחזוקה (החשבון לא נמחק – אם הוא עובד גם באופטיקה, הוא ממשיך שם)
create or replace function public.mt_remove_user(target uuid)
returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not public.mt_caller_ok() then raise exception 'אין הרשאה'; end if;
  if not exists (select 1 from public.profiles p where p.id = target and p.hot_mt and p.role = 'contractor') then
    raise exception 'אפשר להוציא רק טכנאים של מחלקת התחזוקה';
  end if;
  update public.profiles set hot_mt = false where id = target;
  return true;
end $$;

revoke all on function public.mt_caller_ok() from public, anon;
revoke all on function public.mt_list_users() from public, anon;
revoke all on function public.mt_update_user(uuid, text, text, text) from public, anon;
revoke all on function public.mt_remove_user(uuid) from public, anon;
grant execute on function public.mt_caller_ok() to authenticated;
grant execute on function public.mt_list_users() to authenticated;
grant execute on function public.mt_update_user(uuid, text, text, text) to authenticated;
grant execute on function public.mt_remove_user(uuid) to authenticated;

-- ===== הפרדה מבנית בשרת (14.12) =====
-- מנהל תחזוקה רואה / מאשר / מוחק רק דיווחי תחזוקה ורק מיקומים של תחזוקה – גם אם ינסה לעקוף את האתר.
-- המדיניות היא RESTRICTIVE: היא רק מצמצמת למנהל תחזוקה, ולא משנה כלום לך, לגל, למנהלים האחרים ולטכנאים.

create or replace function public.is_mt_mgr() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'manager' and p.dept = 'hotmt');
$$;

-- האם הדיווח שייך לתחזוקה (בטוח גם אם השדה ריק או לא תקין)
create or replace function public.rep_is_mt(d anyelement) returns boolean
language plpgsql immutable as $$
begin
  return coalesce((d::text)::jsonb ->> 'dept', '') = 'hotmt';
exception when others then
  return false;
end $$;

grant execute on function public.is_mt_mgr() to authenticated;

drop policy if exists "mt manager only maintenance" on public.reports;
create policy "mt manager only maintenance" on public.reports as restrictive for all to authenticated
  using (not public.is_mt_mgr() or public.rep_is_mt(details))
  with check (not public.is_mt_mgr() or public.rep_is_mt(details));

alter table public.saved_locations add column if not exists dept text;
drop policy if exists "mt manager only maintenance locs" on public.saved_locations;
create policy "mt manager only maintenance locs" on public.saved_locations as restrictive for all to authenticated
  using (not public.is_mt_mgr() or dept = 'hotmt')
  with check (not public.is_mt_mgr() or dept = 'hotmt');

-- =====================================================================
-- הפרדה מבנית בשרת: מנהל תחזוקה רואה ונוגע רק בנתוני התחזוקה.
-- מדיניות "restrictive" מצטרפת להרשאות הקיימות (לא מחליפה אותן): לכל שאר המשתמשים – שום שינוי.
-- מנהל מערכת ושאר המנהלים ממשיכים לראות הכל.
-- =====================================================================

-- האם המשתמש המחובר הוא מנהל תחזוקה?
create or replace function public.is_mt_mgr() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'manager' and p.dept = 'hotmt');
$$;

-- המחלקה של דיווח (מתוך details.dept). עובד גם אם details שמור כטקסט; טקסט פגום = לא תחזוקה
create or replace function public.report_dept(d anyelement) returns text
language plpgsql immutable as $$
begin
  return (d::text)::jsonb ->> 'dept';
exception when others then
  return null;
end $$;

-- האם הדיווח עם המזהה הזה הוא דיווח תחזוקה (לתמונות)
create or replace function public.report_is_mt(rid text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.reports r where r.report_id = rid and public.report_dept(r.details) = 'hotmt');
$$;

grant execute on function public.is_mt_mgr() to authenticated;
grant execute on function public.report_dept(anyelement) to authenticated;
grant execute on function public.report_is_mt(text) to authenticated;

-- דיווחים: מנהל תחזוקה – רק דיווחי תחזוקה (קריאה, אישור/עדכון, מחיקה)
drop policy if exists "mt mgr reports select" on public.reports;
create policy "mt mgr reports select" on public.reports as restrictive for select to authenticated
  using (not public.is_mt_mgr() or public.report_dept(details) = 'hotmt');
drop policy if exists "mt mgr reports update" on public.reports;
create policy "mt mgr reports update" on public.reports as restrictive for update to authenticated
  using (not public.is_mt_mgr() or public.report_dept(details) = 'hotmt');
drop policy if exists "mt mgr reports delete" on public.reports;
create policy "mt mgr reports delete" on public.reports as restrictive for delete to authenticated
  using (not public.is_mt_mgr() or public.report_dept(details) = 'hotmt');

-- מיקומים שמורים: מנהל תחזוקה – רק מיקומי תחזוקה (דורש את supabase_hot_locs.sql)
do $$ begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'saved_locations' and column_name = 'dept') then
    execute 'drop policy if exists "mt mgr locs" on public.saved_locations';
    execute 'create policy "mt mgr locs" on public.saved_locations as restrictive for all to authenticated
      using (not public.is_mt_mgr() or dept = ''hotmt'') with check (not public.is_mt_mgr() or dept = ''hotmt'')';
  end if;
end $$;

-- תמונות: מנהל תחזוקה – רק תמונות של דיווחי תחזוקה
drop policy if exists "mt mgr photos select" on storage.objects;
create policy "mt mgr photos select" on storage.objects as restrictive for select to authenticated
  using (bucket_id <> 'report-photos' or not public.is_mt_mgr() or public.report_is_mt((storage.foldername(name))[1]));
drop policy if exists "mt mgr photos delete" on storage.objects;
create policy "mt mgr photos delete" on storage.objects as restrictive for delete to authenticated
  using (bucket_id <> 'report-photos' or not public.is_mt_mgr() or public.report_is_mt((storage.foldername(name))[1]));

-- משתמשים: מנהל תחזוקה רואה רק את עצמו ואת משתמשי התחזוקה, ולא משנה פרופילים ישירות (רק דרך הפונקציות למעלה)
drop policy if exists "mt mgr profiles select" on public.profiles;
create policy "mt mgr profiles select" on public.profiles as restrictive for select to authenticated
  using (not public.is_mt_mgr() or id = auth.uid() or hot_mt or dept = 'hotmt');
drop policy if exists "mt mgr profiles update" on public.profiles;
create policy "mt mgr profiles update" on public.profiles as restrictive for update to authenticated
  using (not public.is_mt_mgr());

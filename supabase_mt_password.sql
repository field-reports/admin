-- 14.12 מנהל תחזוקה מאפס סיסמה – רק לטכנאי תחזוקה (מסומן פיילוט, תפקיד קבלן) ולעצמו.
-- מנהל מערכת יכול כמו היום (גם דרך מסך המשתמשים הרגיל). דורש את supabase_mt_users.sql.
-- להריץ פעם אחת ב-Supabase → SQL Editor. אפשר להריץ שוב בלי נזק.
create extension if not exists pgcrypto with schema extensions;

create or replace function public.mt_set_password(target uuid, new_password text)
returns boolean
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.mt_caller_ok() then raise exception 'אין הרשאה'; end if;
  if length(coalesce(new_password, '')) < 8 then raise exception 'הסיסמה צריכה להיות לפחות 8 תווים'; end if;
  if target <> auth.uid()
     and not exists (select 1 from public.profiles p where p.id = target and p.hot_mt and p.role = 'contractor') then
    raise exception 'אפשר לאפס סיסמה רק לטכנאי תחזוקה או לעצמך';
  end if;
  update auth.users
     set encrypted_password = extensions.crypt(new_password, extensions.gen_salt('bf')),
         email_confirmed_at = coalesce(email_confirmed_at, now()),
         updated_at = now()
   where id = target;
  return found;
end $$;

revoke all on function public.mt_set_password(uuid, text) from public, anon;
grant execute on function public.mt_set_password(uuid, text) to authenticated;

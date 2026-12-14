-- 14.12 מחלקת תחזוקת HOT באתר הניהול: מנהל שמסומן "תחזוקת HOT בלבד" רואה באתר רק דיווחי תחזוקה.
-- להריץ פעם אחת ב-Supabase → SQL Editor. אפשר להריץ שוב בלי נזק.

alter table public.profiles add column if not exists dept text;

-- הגנה: רק מנהל מערכת יכול לשנות את המחלקה של משתמש
create or replace function public.profiles_guard_dept() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.dept is distinct from old.dept
     and auth.uid() is not null
     and not exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin') then
    new.dept := old.dept;
  end if;
  return new;
end $$;

drop trigger if exists profiles_guard_dept on public.profiles;
create trigger profiles_guard_dept before update on public.profiles
  for each row execute function public.profiles_guard_dept();

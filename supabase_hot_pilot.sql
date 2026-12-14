-- 14.12 פיילוט תחזוקת HOT: רק משתמשים מסומנים רואים את הכפתור "תחזוקת HOT" באפליקציית השטח.
-- להריץ פעם אחת ב-Supabase → SQL Editor. אפשר להריץ שוב בלי נזק.

alter table public.profiles add column if not exists hot_mt boolean not null default false;

-- הגנה: רק מנהל מערכת / מנהל יכולים לשנות את הסימון (משתמש רגיל לא יכול לסמן את עצמו)
create or replace function public.profiles_guard_hot_mt() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.hot_mt is distinct from old.hot_mt
     and auth.uid() is not null
     and not exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin', 'manager')) then
    new.hot_mt := old.hot_mt;
  end if;
  return new;
end $$;

drop trigger if exists profiles_guard_hot_mt on public.profiles;
create trigger profiles_guard_hot_mt before update on public.profiles
  for each row execute function public.profiles_guard_hot_mt();

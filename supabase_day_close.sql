-- 21.12 "סגירת יום HOT" (גרסת ניסיון)
-- מנהל מורשה לוחץ "סגירת יום": דיווחי HOT שנקלטים אחרי הלחיצה נספרים ליום העבודה הבא (חמישי → ראשון).
-- הדיווחים עצמם לא משתנים – תאריך הביצוע נשאר כמו שהטכנאי דיווח. נשמרת רק שורה אחת לכל יום שנסגר.
-- מורשים בהתחלה: מנהלי המערכת. אחר כך מוסיפים / מורידים בסימון "סגירת יום HOT" במסך המשתמשים (רק מנהל מערכת).
-- להריץ פעם אחת ב-Supabase → SQL Editor. אפשר להריץ שוב בלי נזק.

-- 1) מי מורשה
do $$
begin
  if not exists (select 1 from pg_attribute where attrelid = 'public.profiles'::regclass and attname = 'day_closer' and not attisdropped) then
    alter table public.profiles add column day_closer boolean not null default false;
    update public.profiles set day_closer = true where role = 'admin';   -- רק בהרצה הראשונה
  end if;
end $$;

-- הגנה: רק מנהל מערכת משנה את הסימון
create or replace function public.profiles_guard_day_closer() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null
     and not exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin') then
    if tg_op = 'INSERT' then new.day_closer := false; else new.day_closer := old.day_closer; end if;
  end if;
  return new;
end $$;
drop trigger if exists profiles_guard_day_closer on public.profiles;
create trigger profiles_guard_day_closer before insert or update on public.profiles
  for each row execute function public.profiles_guard_day_closer();

create or replace function public.hot_day_can() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin', 'manager') and p.day_closer);
$$;
create or replace function public.hot_day_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin', 'manager'));
$$;

-- 2) הימים שנסגרו. last_report_id = הדיווח האחרון שנכנס ליום; כל דיווח חדש ממנו – ליום הבא
create table if not exists public.hot_day_closes (
  day date primary key,
  last_report_id bigint not null,
  closed_at timestamptz not null default now(),
  closed_by uuid,
  closed_name text
);
alter table public.hot_day_closes enable row level security;
revoke all on public.hot_day_closes from anon, authenticated;
grant select on public.hot_day_closes to authenticated;
drop policy if exists "day closes read" on public.hot_day_closes;
create policy "day closes read" on public.hot_day_closes for select to authenticated using (public.hot_day_staff());
-- אין הרשאת כתיבה ישירה: רק דרך שתי הפונקציות

-- 3) סגירה. אם היום כבר נסגר (מישהו לחץ קודם) – לא משנה כלום ומחזיר false
create or replace function public.hot_day_close(p_day date, p_last_id bigint) returns boolean
language plpgsql security definer set search_path = public as $$
declare today date := (now() at time zone 'Asia/Jerusalem')::date; mx bigint;
begin
  if not public.hot_day_can() then raise exception 'אין הרשאה לסגירת יום'; end if;
  if p_day is null or p_day > today or p_day < today - 1 then raise exception 'אפשר לסגור רק את היום'; end if;
  select coalesce(max(id), 0) into mx from public.reports;
  insert into public.hot_day_closes (day, last_report_id, closed_by, closed_name)
  values (p_day, least(coalesce(p_last_id, mx), mx), auth.uid(),
          (select coalesce(nullif(trim(p.full_name), ''), p.email) from public.profiles p where p.id = auth.uid()))
  on conflict (day) do nothing;
  return found;
end $$;

-- 4) ביטול סגירה (לחיצה בטעות)
create or replace function public.hot_day_reopen(p_day date) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not public.hot_day_can() then raise exception 'אין הרשאה לסגירת יום'; end if;
  if p_day < (now() at time zone 'Asia/Jerusalem')::date - 1 then raise exception 'אפשר לבטל רק את הסגירה האחרונה'; end if;
  delete from public.hot_day_closes where day = p_day;
  return found;
end $$;

revoke all on function public.hot_day_can() from public, anon;
revoke all on function public.hot_day_staff() from public, anon;
revoke all on function public.hot_day_close(date, bigint) from public, anon;
revoke all on function public.hot_day_reopen(date) from public, anon;
grant execute on function public.hot_day_can() to authenticated;
grant execute on function public.hot_day_staff() to authenticated;
grant execute on function public.hot_day_close(date, bigint) to authenticated;
grant execute on function public.hot_day_reopen(date) to authenticated;

-- בסוף מוצגת הרשימה: מי רואה את הכפתור
select email, full_name, role from public.profiles where day_closer order by email;

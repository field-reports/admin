-- 16.12 תחזוקת HOT – תקלות שמוקצות לטכנאים מראש (גרסת ניסיון)
-- מי שמקבל את התקלות מעלה קובץ (או מקליד תקלה אחת) באתר הניהול, משייך לטכנאי,
-- ואצל הטכנאי נפתחת באפליקציה משימה שבה הטיקט, המתחם, העיר, הכתובת, מספר הבית והארונית כבר ממולאים.
-- כשהטכנאי שולח את הדיווח – המשימה נסגרת לבד ("בוצע") ומקושרת לדיווח.
-- להריץ פעם אחת ב-Supabase → SQL Editor. אפשר להריץ שוב בלי נזק.

create table if not exists public.hot_tasks (
  id           uuid primary key default gen_random_uuid(),
  created_at   timestamptz not null default now(),
  created_by   uuid default auth.uid(),
  assigned_to  uuid references public.profiles(id) on delete set null,
  status       text not null default 'open' check (status in ('open', 'done', 'cancelled')),
  ticket       text,
  category     text,          -- תקלות / הרחבות / צירי הזנה (לא חובה)
  mitcham      text,          -- מתחם
  city         text,
  address      text,          -- רחוב
  house        text,          -- מספר בית
  cabinet      text,          -- מספר ארונית
  bezeq_order  text,          -- מס' הזמנה בזק (לא חובה)
  notes        text,
  report_id    text,          -- הדיווח שסגר את המשימה
  done_at      timestamptz
);
create index if not exists hot_tasks_assigned_idx on public.hot_tasks (assigned_to, status);
create index if not exists hot_tasks_ticket_idx on public.hot_tasks (ticket);

alter table public.hot_tasks enable row level security;

-- מנהל מערכת / מנהל (כולל מנהל מחלקת התחזוקה) – הכל
create or replace function public.hot_tasks_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin', 'manager'));
$$;
revoke all on function public.hot_tasks_staff() from public, anon;
grant execute on function public.hot_tasks_staff() to authenticated;

drop policy if exists "hot tasks staff" on public.hot_tasks;
create policy "hot tasks staff" on public.hot_tasks for all to authenticated
  using (public.hot_tasks_staff()) with check (public.hot_tasks_staff());

-- טכנאי – רואה רק את המשימות שהוקצו לו (לא יכול לשנות / למחוק)
drop policy if exists "hot tasks own" on public.hot_tasks;
create policy "hot tasks own" on public.hot_tasks for select to authenticated
  using (assigned_to = auth.uid());

grant select, insert, update, delete on public.hot_tasks to authenticated;
revoke all on public.hot_tasks from anon;

-- סגירה אוטומטית: דיווח שנשלח עם details.mtTask סוגר את המשימה
create or replace function public.hot_tasks_close_on_report() returns trigger
language plpgsql security definer set search_path = public as $$
declare tid text;
begin
  begin
    tid := (new.details::text)::jsonb ->> 'mtTask';
  exception when others then
    tid := null;
  end;
  if tid is not null and tid <> '' then
    update public.hot_tasks
       set status = 'done', report_id = new.report_id, done_at = now()
     where id::text = tid and status = 'open';
  end if;
  return new;
end $$;

drop trigger if exists hot_tasks_close_on_report on public.reports;
create trigger hot_tasks_close_on_report after insert or update of details on public.reports
  for each row execute function public.hot_tasks_close_on_report();

-- 16.12 (ערב): בתקלות – בחירה Optical Issue / SP (לא חובה)
alter table public.hot_tasks add column if not exists fault_type text;

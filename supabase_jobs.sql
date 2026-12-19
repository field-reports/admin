-- 19.12 שיבוצי עבודה – שלב 1: שיבוץ מיידי (גרסת ניסיון)
-- מנהל משבץ עבודה לטכנאי מאתר הניהול → הטכנאי מקבל הודעה קופצת + push, והעבודה מופיעה אצלו במסך הבית.
-- הטכנאי לוחץ "קיבלתי" (סטטוס: התקבל), ואז "התחל דיווח" – נפתח דיווח עם החברה, סוג העבודה, הפרויקט, העיר והכתובת ממולאים.
-- כשהדיווח נשלח – השיבוץ נסגר לבד ("בוצע") ומקושר לדיווח.
-- כבר מוכן לשלב 2 (תכנון יומי מראש): planned_date + sort_order.
-- להריץ פעם אחת ב-Supabase → SQL Editor. אפשר להריץ שוב בלי נזק.

create table if not exists public.jobs (
  id            uuid primary key default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  created_by    uuid default auth.uid(),
  assigned_to   uuid references public.profiles(id) on delete set null,
  status        text not null default 'sent' check (status in ('sent', 'accepted', 'done', 'cancelled')),
  urgent        boolean not null default true,
  planned_date  date,              -- שלב 2: תכנון יומי
  sort_order    int,               -- שלב 2: סדר העבודות ביום
  company       text,
  work_type     text,
  project       text,
  city          text,
  address       text,
  house         text,
  location      text,              -- מיקום / מספר (גוב, עמוד, ארונית, קלוז׳ר...) – להצגה לטכנאי
  contact       text,              -- איש קשר / טלפון
  notes         text,
  accepted_at   timestamptz,
  report_id     text,              -- הדיווח שסגר את השיבוץ
  done_at       timestamptz
);
create index if not exists jobs_assigned_idx on public.jobs (assigned_to, status);
create index if not exists jobs_planned_idx on public.jobs (planned_date);

alter table public.jobs enable row level security;

-- מנהל מערכת / מנהל – הכל
create or replace function public.jobs_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin', 'manager'));
$$;
revoke all on function public.jobs_staff() from public, anon;
grant execute on function public.jobs_staff() to authenticated;

drop policy if exists "jobs staff" on public.jobs;
create policy "jobs staff" on public.jobs for all to authenticated
  using (public.jobs_staff()) with check (public.jobs_staff());

-- טכנאי – רואה רק את השיבוצים שלו (לא משנה ולא מוחק; "קיבלתי" עובר דרך הפונקציה למטה)
drop policy if exists "jobs own" on public.jobs;
create policy "jobs own" on public.jobs for select to authenticated
  using (assigned_to = auth.uid());

grant select, insert, update, delete on public.jobs to authenticated;
revoke all on public.jobs from anon;

-- "קיבלתי" – הטכנאי מאשר שראה את השיבוץ. רק שיבוץ שלו, ורק כשהוא עדיין "נשלח".
create or replace function public.job_accept(p_id uuid) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  update public.jobs set status = 'accepted', accepted_at = now()
   where id = p_id and assigned_to = auth.uid() and status = 'sent';
  return found;
end $$;
revoke all on function public.job_accept(uuid) from public, anon;
grant execute on function public.job_accept(uuid) to authenticated;

-- סגירה אוטומטית: דיווח שנשלח עם details.jobId סוגר את השיבוץ
create or replace function public.jobs_close_on_report() returns trigger
language plpgsql security definer set search_path = public as $$
declare jid text;
begin
  begin
    jid := (new.details::text)::jsonb ->> 'jobId';
  exception when others then
    jid := null;
  end;
  if jid is not null and jid <> '' then
    update public.jobs
       set status = 'done', report_id = new.report_id, done_at = now(),
           accepted_at = coalesce(accepted_at, now())
     where id::text = jid and status in ('sent', 'accepted');
  end if;
  return new;
end $$;

drop trigger if exists jobs_close_on_report on public.reports;
create trigger jobs_close_on_report after insert or update of details on public.reports
  for each row execute function public.jobs_close_on_report();

-- 20.12 שיבוצי עבודה – מחיקה לגמרי: רק אבי (avi@tiecom.co.il). שאר המנהלים יכולים רק לבטל.
-- להריץ פעם אחת ב-Supabase → SQL Editor (אחרי supabase_jobs.sql). אפשר להריץ שוב בלי נזק.

-- מנהלים: צפייה, יצירה ועדכון (בלי מחיקה)
drop policy if exists "jobs staff" on public.jobs;
drop policy if exists "jobs staff read" on public.jobs;
drop policy if exists "jobs staff insert" on public.jobs;
drop policy if exists "jobs staff update" on public.jobs;
create policy "jobs staff read" on public.jobs for select to authenticated using (public.jobs_staff());
create policy "jobs staff insert" on public.jobs for insert to authenticated with check (public.jobs_staff());
create policy "jobs staff update" on public.jobs for update to authenticated using (public.jobs_staff()) with check (public.jobs_staff());

-- מחיקה – רק אבי
drop policy if exists "jobs delete avi" on public.jobs;
create policy "jobs delete avi" on public.jobs for delete to authenticated
  using (public.jobs_staff() and lower(coalesce(auth.jwt() ->> 'email', '')) = 'avi@tiecom.co.il');

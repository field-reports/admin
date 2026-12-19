-- 19.12 שיבוצי עבודה – תמונות ומיקום מדויק (גרסת ניסיון)
-- המנהל מצרף לשיבוץ תמונות ונ.צ (נקודה מדויקת). הטכנאי רואה את התמונות בכרטיס השיבוץ ומנווט לנקודה.
-- התמונות נשמרות בתיקייה הפרטית task-photos, בתת-תיקייה job-<מזהה השיבוץ>/ –
-- רק מנהלים, והטכנאי שהשיבוץ שלו, יכולים לראות אותן. הן לא נכנסות לדיווח ולא להתחשבנות.
-- להריץ פעם אחת ב-Supabase → SQL Editor (אחרי supabase_jobs.sql). אפשר להריץ שוב בלי נזק.

alter table public.jobs add column if not exists photos jsonb not null default '[]'::jsonb;
alter table public.jobs add column if not exists lat double precision;
alter table public.jobs add column if not exists lng double precision;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('task-photos', 'task-photos', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'])
on conflict (id) do update set public = false;

-- מנהלים (admin / manager) – העלאה, צפייה ומחיקה של תמונות השיבוצים
drop policy if exists "job photos staff" on storage.objects;
create policy "job photos staff" on storage.objects for all to authenticated
  using (bucket_id = 'task-photos' and (storage.foldername(name))[1] like 'job-%' and public.jobs_staff())
  with check (bucket_id = 'task-photos' and (storage.foldername(name))[1] like 'job-%' and public.jobs_staff());

-- טכנאי – צפייה בלבד, ורק בתמונות של שיבוץ שלו
drop policy if exists "job photos own" on storage.objects;
create policy "job photos own" on storage.objects for select to authenticated
  using (
    bucket_id = 'task-photos'
    and exists (
      select 1 from public.jobs j
      where 'job-' || j.id::text = (storage.foldername(name))[1] and j.assigned_to = auth.uid()
    )
  );

-- 17.12 תמונות לתקלות HOT (גרסת ניסיון)
-- מנהל שמשייך תקלה לטכנאי יכול לצרף לה תמונה אחת או כמה (צילום מסך / תמונה של התקלה).
-- התמונות נשמרות בתיקייה פרטית נפרדת (task-photos) – רק מנהלים, והטכנאי שהתקלה שויכה אליו, יכולים לראות אותן.
-- התמונות רק להצגה לטכנאי – הן לא נכנסות לדיווח ולא להתחשבנות.
-- להריץ פעם אחת ב-Supabase → SQL Editor. אפשר להריץ שוב בלי נזק.

alter table public.hot_tasks add column if not exists photos jsonb not null default '[]'::jsonb;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('task-photos', 'task-photos', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'])
on conflict (id) do update set public = false;

-- מנהלים (admin / manager) – העלאה, צפייה ומחיקה
drop policy if exists "task photos staff" on storage.objects;
create policy "task photos staff" on storage.objects for all to authenticated
  using (bucket_id = 'task-photos' and public.hot_tasks_staff())
  with check (bucket_id = 'task-photos' and public.hot_tasks_staff());

-- טכנאי – צפייה בלבד, ורק בתמונות של תקלה ששויכה אליו (התיקייה = מזהה התקלה)
drop policy if exists "task photos own" on storage.objects;
create policy "task photos own" on storage.objects for select to authenticated
  using (
    bucket_id = 'task-photos'
    and exists (
      select 1 from public.hot_tasks t
      where t.id::text = (storage.foldername(name))[1] and t.assigned_to = auth.uid()
    )
  );

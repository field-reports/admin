-- 23.12 מחלקת תשתיות – מפת השחלות באתר הניהול (גרסת ניסיון)
-- שתי טבלאות חדשות ותיקיית קבצים פרטית. לא נוגע בשום טבלה קיימת (דיווחים, משתמשים, שיבוצים).
-- מי נכנס: מנהל מערכת ומנהל, אחרי אימות דו-שלבי. מנהל של תחזוקת HOT בלבד – לא.
-- להריץ פעם אחת ב-Supabase → SQL Editor. אפשר להריץ שוב בלי נזק.

create or replace function public.infra_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
     and exists (select 1 from public.profiles p where p.id = auth.uid()
                 and (p.role = 'admin' or (p.role = 'manager' and coalesce(p.dept, '') <> 'hotmt')));
$$;
revoke all on function public.infra_staff() from public, anon;
grant execute on function public.infra_staff() to authenticated;

-- צירים (מפות): שם, חברה, מתאריך, מיקום קובץ המפה
create table if not exists public.infra_projects (
  id          text primary key,
  data        jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  updated_by  uuid default auth.uid()
);
-- שורה לכל כבל ולכל קלוז'ר בציר: מידות, תוף, צוות, תאריך, אישור
create table if not exists public.infra_items (
  id          text primary key,
  project_id  text not null references public.infra_projects(id) on delete cascade,
  data        jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now(),
  updated_by  uuid default auth.uid()
);
create index if not exists infra_items_project_idx on public.infra_items (project_id);

create or replace function public.infra_touch() returns trigger language plpgsql set search_path = public as $$
begin new.updated_at := now(); new.updated_by := auth.uid(); return new; end $$;
drop trigger if exists infra_projects_touch on public.infra_projects;
create trigger infra_projects_touch before update on public.infra_projects for each row execute function public.infra_touch();
drop trigger if exists infra_items_touch on public.infra_items;
create trigger infra_items_touch before update on public.infra_items for each row execute function public.infra_touch();

alter table public.infra_projects enable row level security;
alter table public.infra_items enable row level security;
drop policy if exists "infra projects staff" on public.infra_projects;
create policy "infra projects staff" on public.infra_projects for all to authenticated
  using (public.infra_staff()) with check (public.infra_staff());
drop policy if exists "infra items staff" on public.infra_items;
create policy "infra items staff" on public.infra_items for all to authenticated
  using (public.infra_staff()) with check (public.infra_staff());
grant select, insert, update, delete on public.infra_projects, public.infra_items to authenticated;
revoke all on public.infra_projects, public.infra_items from anon;

-- קבצים: המפות המעובדות וסקיצות הביצוע. תיקייה פרטית
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('infra', 'infra', false, 41943040, array['application/json', 'application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "infra files staff" on storage.objects;
create policy "infra files staff" on storage.objects for all to authenticated
  using (bucket_id = 'infra' and public.infra_staff()) with check (bucket_id = 'infra' and public.infra_staff());

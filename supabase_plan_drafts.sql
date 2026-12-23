-- 23.12 סידור עבודה מראש – טיוטה משותפת (גרסת ניסיון)
-- שורות סידור שעוד לא נשלחו נשמרות כאן, וכל המנהלים רואים ועורכים אותן. בשליחה הן נמחקות מכאן ונכנסות ל-jobs.
-- טבלה נפרדת מ-jobs בכוונה: לטכנאים אין שום גישה אליה, ולכן טיוטה לא יכולה להופיע אצל טכנאי.
-- להריץ פעם אחת ב-Supabase → SQL Editor (אחרי supabase_jobs.sql). אפשר להריץ שוב בלי נזק.

create table if not exists public.plan_drafts (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  created_by  uuid default auth.uid(),
  by_name     text,                 -- שם המנהל שהוסיף את השורה (לתצוגה)
  pos         bigint not null default 0,   -- סדר השורות בטבלה
  data        jsonb not null
);

alter table public.plan_drafts enable row level security;
drop policy if exists "plan drafts staff" on public.plan_drafts;
create policy "plan drafts staff" on public.plan_drafts for all to authenticated
  using (public.jobs_staff()) with check (public.jobs_staff());

revoke all on public.plan_drafts from anon;
grant select, insert, update, delete on public.plan_drafts to authenticated;
notify pgrst, 'reload schema';

-- שגיאות מאפליקציית השטח: כשמשהו נתקע אצל טכנאי, השגיאה נשמרת כאן ומוצגת באתר הניהול.
-- מריצים פעם אחת ב-Supabase: SQL Editor → מדביקים → Run. מותר להריץ שוב – בטוח.
create table if not exists public.app_errors (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  user_id uuid default auth.uid(),
  user_email text,
  contractor_name text,
  app_ver text,
  page text,
  message text,
  stack text,
  ctx jsonb,
  online boolean,
  ua text
);
alter table public.app_errors enable row level security;

-- טכנאי מחובר יכול רק להוסיף שגיאה של עצמו (לא לקרוא, לא לשנות)
drop policy if exists app_errors_insert on public.app_errors;
create policy app_errors_insert on public.app_errors for insert to authenticated
  with check (user_id = auth.uid() and length(coalesce(message, '')) <= 2000 and length(coalesce(stack, '')) <= 4000);

-- רק מנהל / אדמין רואים ומוחקים
drop policy if exists app_errors_read on public.app_errors;
create policy app_errors_read on public.app_errors for select to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin', 'manager')));
drop policy if exists app_errors_delete on public.app_errors;
create policy app_errors_delete on public.app_errors for delete to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));

revoke all on public.app_errors from anon;
grant insert, select, delete on public.app_errors to authenticated;
grant usage on sequence public.app_errors_id_seq to authenticated;

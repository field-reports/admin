-- 19.12 תחזוקת HOT – "קיבלתי" לתקלות שמוקצות לטכנאים (גרסת ניסיון)
-- הטכנאי לוחץ "קיבלתי" על תקלה שהוקצתה לו, ובאתר הניהול רואים שהתקלה התקבלה ומתי.
-- להריץ פעם אחת ב-Supabase → SQL Editor (אחרי supabase_hot_tasks.sql). אפשר להריץ שוב בלי נזק.

alter table public.hot_tasks add column if not exists accepted_at timestamptz;

-- רק התקלה של הטכנאי עצמו, ורק כשהיא פתוחה ועוד לא אושרה
create or replace function public.hot_task_accept(p_id uuid) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  update public.hot_tasks set accepted_at = now()
   where id = p_id and assigned_to = auth.uid() and status = 'open' and accepted_at is null;
  return found;
end $$;
revoke all on function public.hot_task_accept(uuid) from public, anon;
grant execute on function public.hot_task_accept(uuid) to authenticated;

-- העברת תקלה לטכנאי אחר מאפסת את ה"קיבלתי" (הטכנאי החדש צריך לאשר בעצמו)
create or replace function public.hot_tasks_reset_accept() returns trigger
language plpgsql as $$
begin
  if new.assigned_to is distinct from old.assigned_to then new.accepted_at := null; end if;
  return new;
end $$;
drop trigger if exists hot_tasks_reset_accept on public.hot_tasks;
create trigger hot_tasks_reset_accept before update of assigned_to on public.hot_tasks
  for each row execute function public.hot_tasks_reset_accept();

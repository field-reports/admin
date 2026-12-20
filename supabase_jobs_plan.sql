-- 20.12 סידור עבודה מראש (גרסת ניסיון)
-- מנהל מעלה סידור עבודה ליום (מאקסל או ידנית) → כל טכנאי מקבל הודעה אחת עם כל המשימות שלו.
-- הטכנאי מסמן ✓ על כל משימה שביצע; הסידור נשאר אצלו במסך הבית עד שכל המשימות סומנו.
-- מנהל יכול למחוק (לבטל) משימה – היא נעלמת מהטכנאי.
-- משתמש בטבלת jobs הקיימת: urgent = false, planned_date = תאריך הסידור, sort_order = הסדר ביום.
-- להריץ פעם אחת ב-Supabase → SQL Editor (אחרי supabase_jobs.sql). אפשר להריץ שוב בלי נזק.

create index if not exists jobs_plan_idx on public.jobs (assigned_to, planned_date) where urgent = false;

-- "✓ בוצע" – הטכנאי מסמן משימה מהסידור שלו
create or replace function public.job_plan_done(p_id uuid) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  update public.jobs set status = 'done', done_at = now(), accepted_at = coalesce(accepted_at, now())
   where id = p_id and assigned_to = auth.uid() and urgent = false and status in ('sent', 'accepted');
  return found;
end $$;
revoke all on function public.job_plan_done(uuid) from public, anon;
grant execute on function public.job_plan_done(uuid) to authenticated;

-- ביטול סימון (טעות) – רק משימה מהסידור שסומנה ידנית, לא כזו שנסגרה מדיווח
create or replace function public.job_plan_undo(p_id uuid) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  update public.jobs set status = 'accepted', done_at = null
   where id = p_id and assigned_to = auth.uid() and urgent = false and status = 'done' and report_id is null;
  return found;
end $$;
revoke all on function public.job_plan_undo(uuid) from public, anon;
grant execute on function public.job_plan_undo(uuid) to authenticated;

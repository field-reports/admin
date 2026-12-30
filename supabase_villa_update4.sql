-- 30.12 וילות, עדכון 4: הערה באתר כשמתקין מחק דיווח
-- מריצים פעם אחת ב-Supabase: SQL Editor → מדביקים → Run. מותר להריץ שוב. לא מוחק ולא משנה דיווחים קיימים. דורש את supabase_villa.sql.
-- מתקין מחק דיווח אצלו באפליקציה: הדיווח והתמונות נשארים באתר ובאקסל, ורק נרשם מתי הוא מחק. מתקין יכול לסמן רק דיווח שלו
alter table public.villa_reports add column if not exists removed_at timestamptz;
create or replace function public.villa_user_removed(p_wid uuid, p_at timestamptz default null) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.villa_reporter() then raise exception 'אין הרשאה'; end if;
  update public.villa_reports set removed_at = least(now(), greatest(coalesce(p_at, now()), created_at - interval '1 day')), updated_at = now()
   where wid = p_wid and user_id = auth.uid() and removed_at is null;
  return found;
end $$;
revoke all on function public.villa_user_removed(uuid, timestamptz) from public, anon;
grant execute on function public.villa_user_removed(uuid, timestamptz) to authenticated;
notify pgrst, 'reload schema';
select 'מוכן ✓' as "עדכון 4 – הערה על מחיקה";

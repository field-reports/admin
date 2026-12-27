-- 28.12 חסימה: בלי התחברות אי אפשר לקרוא, לשלוח, לשנות או למחוק דיווחים, ואי אפשר להעלות או למחוק תמונות.
-- !! להריץ רק אחרי שעברנו יחד על התוצאה של supabase_anon_1_check.sql ואחרי שהגרסה החדשה של האפליקציה אצל הטכנאים.
-- משתמשים מחוברים לא מושפעים. לא משנה ולא מוחק נתונים. מותר להריץ שוב.
-- ביטול: drop policy "no anon reports" on public.reports; drop policy "no anon files" on storage.objects;
do $$ begin
  if not (select relrowsecurity from pg_class where oid = 'public.reports'::regclass) then
    raise exception 'הגנת השורות על הדיווחים כבויה. לא שיניתי כלום – שלח לקלוד צילום של ההודעה הזו';
  end if;
end $$;
drop policy if exists "no anon reports" on public.reports;
create policy "no anon reports" on public.reports as restrictive for all to anon using (false) with check (false);
drop policy if exists "no anon files" on storage.objects;
create policy "no anon files" on storage.objects as restrictive for all to anon
  using (bucket_id not in ('report-photos', 'task-photos')) with check (bucket_id not in ('report-photos', 'task-photos'));
select tablename as "טבלה", policyname as "חוק", 'פעיל' as "מצב" from pg_policies where policyname in ('no anon reports', 'no anon files');

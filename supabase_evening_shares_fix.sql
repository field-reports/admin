-- 28.12 תיקון: השורה "📵 דיווחים לא שותפו בוואטסאפ" בסיכום של 19:30 לא הופיעה אף פעם,
-- כי היא חיפשה עמודה שלא קיימת בטבלת הדיווחים (created_at). מעכשיו לפי updated_at.
-- משנה רק את השורה הזו. לא משנה מי מקבל את הסיכום, מתי, ואת שאר התוכן. לא משנה דיווחים.
-- מריצים פעם אחת ב-Supabase: SQL Editor → מדביקים → Run. מותר להריץ שוב.
do $do$
declare d text; n int;
begin
  -- בדיקה שהחיפוש החדש באמת עובד לפני שמשנים משהו
  select count(*) into n from public.reports r0 where r0.updated_at < now() - interval '1 hour' and r0.updated_at >= now() - interval '14 days';
  d := pg_get_functiondef('public.evening_summary_build()'::regprocedure);
  if position('r0.created_at' in d) > 0 then
    execute replace(d, 'r0.created_at', 'r0.updated_at');
  elsif position('r0.updated_at' in d) = 0 then
    raise exception 'לא נמצאה השורה לתיקון. לא שונה כלום – שלח לקלוד צילום של ההודעה הזו';
  end if;
end $do$;
-- כך ייראה הסיכום עכשיו (רק תצוגה, לא נשלח לאף אחד)
select title as "כותרת", body as "תוכן" from public.evening_summary_build();

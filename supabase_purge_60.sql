-- !! 28.12 קובץ ישן, כבר הורץ. לא להריץ שוב: הוא יבטל שינויים חדשים יותר. הקובץ העדכני: supabase_evening_1930.sql
-- (להקמה מחדש מאפס בלבד: מוחקים את שלוש השורות הבאות, ומריצים אחר כך את הקובץ העדכני)
do $$ begin
  raise exception 'קובץ ישן – לא הורץ ולא שונה כלום. הקובץ העדכני: supabase_evening_1930.sql';
end $$;

-- מנוי Pro: התמונות נמחקות אוטומטית 60 יום אחרי "נשמר בשרת" (במקום 21).
-- מעדכן רק את שורת "🧹 התמונות יימחקו בקרוב" בסיכום הבוקר: אזהרה 3 ימים לפני (57+ ימים במקום 18+).
-- מריצים פעם אחת: SQL Editor → מדביקים → Run. מותר להריץ שוב – בטוח.
-- לא משנה דיווחים, לא נוגע בתזמונים, בקוד הסודי או בסיכום הערב.

do $$
declare d text;
begin
  d := pg_get_functiondef('public.morning_summary_build()'::regprocedure);
  if position('interval ''18 days''' in d) > 0 then
    execute replace(d, 'interval ''18 days''', 'interval ''57 days''');
    raise notice 'עודכן: אזהרת מחיקה בסיכום הבוקר = 57+ ימים';
  elsif position('interval ''57 days''' in d) > 0 then
    raise notice 'כבר מעודכן – אין מה לשנות';
  else
    raise exception 'לא נמצאה שורת המחיקה בסיכום הבוקר – שלח לי צילום של ההודעה הזו';
  end if;
end $$;

-- בדיקה (לא חובה): select * from public.morning_summary_preview();

-- 28.12 סיכום יומי: רק אחד, בשעה 19:30 שעון ישראל, גם בקיץ וגם בחורף. בלי סיכום בוקר.
-- זה הקובץ היחיד שקובע את שעת הסיכום. לא משנה מי מקבל אותו, מה כתוב בו ובאילו ימים הוא יוצא (הימים נלקחים מהתזמון הקיים).
-- איך: התזמון של Supabase עובד לפי שעון עולמי, ולכן הוא בודק פעמיים (16:30 ו-17:30) ושולח רק בפעם שבה בישראל 19:30.
-- מריצים פעם אחת ב-Supabase: SQL Editor → מדביקים → Run. מותר להריץ שוב.
do $do$
declare days text;
begin
  select split_part(schedule, ' ', 5) into days from cron.job where jobname = 'evening-summary' limit 1;
  perform cron.unschedule(jobid) from cron.job where jobname in ('morning-summary', 'evening-summary');
  perform cron.schedule('evening-summary', '30 16,17 * * ' || coalesce(nullif(days, ''), '0-4'), $cron$
  select net.http_post(
    url := 'https://oisozmbfaebtqicleufm.supabase.co/functions/v1/send-push',
    headers := jsonb_build_object('Content-Type', 'application/json',
                 'apikey', 'sb_publishable_8F8GsbT_3oCguIchXRwe0A_zATL1KWA',
                 'Authorization', 'Bearer sb_publishable_8F8GsbT_3oCguIchXRwe0A_zATL1KWA'),
    body := jsonb_build_object('event', 'evening_summary', 'token', (select token from public.summary_cron_secret where id = 1)))
  where extract(hour from now() at time zone 'Asia/Jerusalem') = 19
$cron$);
end $do$;
select jobname as "משימה", schedule as "תזמון (שעון עולמי)", active as "פעיל" from cron.job order by jobname;

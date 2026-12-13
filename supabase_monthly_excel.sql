-- סבב 3: התראה חודשית "האקסל החודשי מוכן" – ב-1 לכל חודש ב-08:00 (שעון חורף), רק לאבי.
-- לחיצה על ההתראה פותחת את אתר הניהול, ואחרי כניסה (סיסמה + קוד) – כפתור אחד שמוריד את האקסל של החודש שעבר.
-- לפני ההרצה: מעדכנים את הפונקציה send-push לקוד החדש (supabase/send-push.ts) ולוחצים Deploy.
-- מריצים פעם אחת: SQL Editor → מדביקים → Run. מותר להריץ שוב – בטוח. לא משנה דיווחים.
-- דורש שהקובץ supabase_summaries_v3.sql כבר הורץ (משתמש באותו קוד סודי).

create table if not exists public.monthly_excel_log (id bigserial primary key, sent_at timestamptz not null default now(), month text);
alter table public.monthly_excel_log enable row level security;
revoke all on public.monthly_excel_log from anon, authenticated;

create or replace function public.monthly_excel_targets(p_token text)
returns table (t_endpoint text, t_p256dh text, t_auth text, title text, body text, link text)
language plpgsql security definer set search_path = public as $$
declare
  m date := (date_trunc('month', (now() at time zone 'Asia/Jerusalem')::date) - interval '1 month')::date;
  mk text := to_char(m, 'YYYY-MM');
  names text[] := array['ינואר','פברואר','מרץ','אפריל','מאי','יוני','יולי','אוגוסט','ספטמבר','אוקטובר','נובמבר','דצמבר'];
  lbl text := names[extract(month from m)::int] || ' ' || extract(year from m)::int;
  n int;
begin
  if not public.summary_token_ok(p_token) then return; end if;
  if exists (select 1 from public.monthly_excel_log where sent_at > now() - interval '20 hours') then return; end if;
  select count(distinct r.report_id) into n from public.reports r
   where left(r.date::text, 7) = mk and coalesce(public.ms_safe_json(r.details::text) -> 'test', 'false'::jsonb) <> 'true'::jsonb;
  insert into public.monthly_excel_log (month) values (mk);
  return query
    select s.endpoint::text, s.p256dh::text, s.auth::text,
           ('📊 האקסל החודשי מוכן – ' || lbl)::text,
           (n || ' דיווחים ב' || lbl || '. לחץ כדי להוריד את האקסל (אחרי כניסה עם קוד).')::text,
           ('./#xl=' || mk)::text
      from public.push_subscriptions s
      join auth.users u on u.id = s.user_id
     where lower(u.email) = 'avi@tiecom.co.il';
end $$;
revoke all on function public.monthly_excel_targets(text) from public;
grant execute on function public.monthly_excel_targets(text) to anon, authenticated;

-- תזמון: 1 לכל חודש, 06:00 UTC = 08:00 בחורף (09:00 בקיץ)
select cron.unschedule(jobid) from cron.job where jobname = 'monthly-excel';
select cron.schedule('monthly-excel', '0 6 1 * *', $cron$
  select net.http_post(
    url := 'https://oisozmbfaebtqicleufm.supabase.co/functions/v1/send-push',
    headers := jsonb_build_object('Content-Type', 'application/json',
                 'apikey', 'sb_publishable_8F8GsbT_3oCguIchXRwe0A_zATL1KWA',
                 'Authorization', 'Bearer sb_publishable_8F8GsbT_3oCguIchXRwe0A_zATL1KWA'),
    body := jsonb_build_object('event', 'monthly_excel', 'token', (select token from public.summary_cron_secret where id = 1)))
$cron$);

-- בדיקה מיידית (לא חובה) – שולח עכשיו את ההתראה של החודש שעבר לטלפון של אבי:
--   select net.http_post(url := 'https://oisozmbfaebtqicleufm.supabase.co/functions/v1/send-push',
--     headers := jsonb_build_object('Content-Type','application/json','apikey','sb_publishable_8F8GsbT_3oCguIchXRwe0A_zATL1KWA','Authorization','Bearer sb_publishable_8F8GsbT_3oCguIchXRwe0A_zATL1KWA'),
--     body := jsonb_build_object('event','monthly_excel','token',(select token from public.summary_cron_secret where id = 1)));

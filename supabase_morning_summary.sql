-- !! 28.12 קובץ ישן, כבר הורץ. לא להריץ שוב: הוא יבטל שינויים חדשים יותר. הקובץ העדכני: supabase_evening_1930.sql
-- (להקמה מחדש מאפס בלבד: מוחקים את שלוש השורות הבאות, ומריצים אחר כך את הקובץ העדכני)
do $$ begin
  raise exception 'קובץ ישן – לא הורץ ולא שונה כלום. הקובץ העדכני: supabase_evening_1930.sql';
end $$;

-- סיכום בוקר בהתראה (רק לאבי): ימים א׳–ה׳ ב-07:30.
-- מריצים פעם אחת: SQL Editor → מדביקים → Run. מותר להריץ שוב.
-- דורש גם עדכון של הפונקציה send-push (הקוד המעודכן נשלח בצ׳אט).
create extension if not exists pg_net;

create table if not exists public.morning_summary_log (id bigserial primary key, sent_at timestamptz not null default now());
alter table public.morning_summary_log add column if not exists last_report_id bigint;
alter table public.morning_summary_log enable row level security;   -- אין גישה מבחוץ בכלל
revoke all on public.morning_summary_log from anon, authenticated;

-- מחזירה את הטקסט + הטלפונים של אבי. לכל היותר פעם ב-3 שעות (כדי שאי אפשר יהיה להציף אותו בהתראות).
-- "דיווחים חדשים" = מאז הסיכום הקודם (לפי מספר השורה בטבלה). בפעם הראשונה – לפי תאריך הביצוע מאתמול.
create or replace function public.morning_summary_targets()
returns table (t_endpoint text, t_p256dh text, t_auth text, title text, body text)
language plpgsql security definer set search_path = public as $$
declare since timestamptz; last_id bigint; max_id bigint; n_new int; n_pend int; n_nsrv int; n_err int := 0; txt text;
begin
  if exists (select 1 from public.morning_summary_log where sent_at > now() - interval '3 hours') then return; end if;
  select l.sent_at, l.last_report_id into since, last_id from public.morning_summary_log l order by l.id desc limit 1;
  since := greatest(coalesce(since, now() - interval '1 day'), now() - interval '4 days');
  select coalesce(max(id), 0) into max_id from public.reports;

  if last_id is null then
    select count(*) into n_new from public.reports r
     where left(r.date::text, 10) >= to_char((now() at time zone 'Asia/Jerusalem')::date - 1, 'YYYY-MM-DD')
       and coalesce(r.details::text, '') !~ '"test"\s*:\s*true';
  else
    select count(*) into n_new from public.reports r
     where r.id > last_id and coalesce(r.details::text, '') !~ '"test"\s*:\s*true';
  end if;
  select count(*) into n_pend from public.reports r
   where r.approval_status is null and coalesce(r.details::text, '') !~ '"test"\s*:\s*true';
  select count(*) into n_nsrv from public.reports r
   where r.exported_at is null and coalesce(r.details::text, '') !~ '"test"\s*:\s*true';
  begin
    execute 'select count(*) from public.app_errors where created_at >= $1' into n_err using since;
  exception when undefined_table then n_err := 0;
  end;

  txt := n_new || ' דיווחים חדשים · ' || n_pend || ' ממתינים לאישור · ' || n_nsrv || ' טרם נשמרו בשרת'
         || case when n_err > 0 then ' · ' || n_err || ' שגיאות באפליקציה' else '' end;
  insert into public.morning_summary_log (last_report_id) values (max_id);

  return query
    select s.endpoint::text, s.p256dh::text, s.auth::text, '☀️ סיכום בוקר'::text, txt
      from public.push_subscriptions s
      join auth.users u on u.id = s.user_id
     where lower(u.email) = 'avi@tiecom.co.il';
end $$;
revoke all on function public.morning_summary_targets() from public;
grant execute on function public.morning_summary_targets() to anon, authenticated;

-- תזמון: א׳–ה׳ 05:30 UTC = 07:30 שעון ישראל בחורף (08:30 בקיץ)
select cron.unschedule(jobid) from cron.job where jobname = 'morning-summary';
select cron.schedule('morning-summary', '30 5 * * 0-4', $cron$
  select net.http_post(
    url := 'https://oisozmbfaebtqicleufm.supabase.co/functions/v1/send-push',
    headers := jsonb_build_object('Content-Type', 'application/json',
                 'apikey', 'sb_publishable_8F8GsbT_3oCguIchXRwe0A_zATL1KWA',
                 'Authorization', 'Bearer sb_publishable_8F8GsbT_3oCguIchXRwe0A_zATL1KWA'),
    body := '{"event":"morning_summary"}'::jsonb)
$cron$);

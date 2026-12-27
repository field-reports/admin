-- !! 28.12 קובץ ישן, כבר הורץ. לא להריץ שוב: הוא יבטל שינויים חדשים יותר. הקובץ העדכני: supabase_evening_1930.sql
-- (להקמה מחדש מאפס בלבד: מוחקים את שלוש השורות הבאות, ומריצים אחר כך את הקובץ העדכני)
do $$ begin
  raise exception 'קובץ ישן – לא הורץ ולא שונה כלום. הקובץ העדכני: supabase_evening_1930.sql';
end $$;

-- 21.12 סבב ניקוי: התראה בסיכום הבוקר כשנפח התמונות עובר 80% מ-100GB (מנוי Pro)
-- מחליף רק את morning_summary_targets (מ-supabase_summaries_v3.sql) ומוסיף לגוף ההודעה שורה אחת, רק כשהנפח מעל 80%.
-- להריץ פעם אחת ב-Supabase → SQL Editor. אפשר להריץ שוב בלי נזק.

create or replace function public.morning_summary_targets(p_token text)
returns table (t_endpoint text, t_p256dh text, t_auth text, title text, body text)
language plpgsql security definer set search_path = public, storage as $$
declare ttl text; txt text; max_id bigint; used bigint; pct numeric;
begin
  if not public.summary_token_ok(p_token) then return; end if;
  if exists (select 1 from public.morning_summary_log where sent_at > now() - interval '3 hours') then return; end if;
  select b.title, b.body into ttl, txt from public.morning_summary_build() b;
  -- נפח תמונות: אם מעל 80% – שורת אזהרה בסוף ההודעה
  begin
    select coalesce(sum((o.metadata->>'size')::bigint), 0) into used from storage.objects o where o.bucket_id = 'report-photos';
    pct := round(used::numeric * 100 / (100::numeric * 1024 * 1024 * 1024), 1);
    if pct >= 80 then
      txt := coalesce(txt, '') || E'\n' || '📦 אחסון תמונות: ' || pct || '% מתוך 100GB – כדאי לבדוק במסך "מצב המערכת"';
    end if;
  exception when others then null;   -- בעיה בחישוב הנפח לא עוצרת את הסיכום
  end;
  select coalesce(max(id), 0) into max_id from public.reports;
  insert into public.morning_summary_log (last_report_id) values (max_id);
  return query
    select s.endpoint::text, s.p256dh::text, s.auth::text, ttl, txt
      from public.push_subscriptions s
      join auth.users u on u.id = s.user_id
     where lower(u.email) = 'avi@tiecom.co.il';
end $$;
revoke all on function public.morning_summary_targets(text) from public;
grant execute on function public.morning_summary_targets(text) to anon, authenticated;

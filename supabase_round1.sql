-- סבב 1: (א) זיהוי קבלן לפי מזהה משתמש  (ב) תיקון ושליחה מחדש של דיווח שלא אושר
-- מריצים פעם אחת ב-Supabase: SQL Editor → מדביקים → Run. מותר להריץ שוב – בטוח. לא מוחק ולא משנה דיווחים קיימים
-- (חוץ מהשלמת user_id בדיווחים ישנים לפי שם הקבלן, רק כששם הקבלן שייך למשתמש אחד בלבד).

-- (א) user_id בכל דיווח
alter table public.reports add column if not exists user_id uuid;
comment on column public.reports.user_id is 'המשתמש ששלח את הדיווח (נקבע בשרת – קבלן לא יכול לזייף)';
create index if not exists reports_user_id_idx on public.reports (user_id);

create or replace function public.reports_set_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- קבלן: תמיד המזהה שלו. מנהל / שחזור מסל מחזור: נשאר מה שנשלח (אם נשלח)
  if exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'contractor') then
    new.user_id := auth.uid();
  end if;
  return new;
end $$;
drop trigger if exists reports_set_user_trg on public.reports;
create trigger reports_set_user_trg before insert on public.reports
  for each row execute function public.reports_set_user();

-- השלמה לדיווחים ישנים: רק כששם הקבלן שייך בדיוק למשתמש אחד
update public.reports r set user_id = p.id
from public.profiles p
where r.user_id is null
  and p.role = 'contractor'
  and coalesce(p.contractor_name, '') <> ''
  and p.contractor_name = r.contractor_name
  and (select count(*) from public.profiles p2 where p2.contractor_name = p.contractor_name) = 1;

-- (ב) קבלן מתקן דיווח שלא אושר ושולח מחדש → הדיווח חוזר ל"ממתין לאישור"
do $outer$
declare t_ph text; t_det text; t_proj text; t_city text; t_addr text; t_date text; t_co text;
begin
  select format_type(atttypid, atttypmod) into t_ph   from pg_attribute where attrelid = 'public.reports'::regclass and attname = 'photos';
  select format_type(atttypid, atttypmod) into t_det  from pg_attribute where attrelid = 'public.reports'::regclass and attname = 'details';
  select format_type(atttypid, atttypmod) into t_proj from pg_attribute where attrelid = 'public.reports'::regclass and attname = 'project';
  select format_type(atttypid, atttypmod) into t_city from pg_attribute where attrelid = 'public.reports'::regclass and attname = 'city';
  select format_type(atttypid, atttypmod) into t_addr from pg_attribute where attrelid = 'public.reports'::regclass and attname = 'address';
  select format_type(atttypid, atttypmod) into t_date from pg_attribute where attrelid = 'public.reports'::regclass and attname = 'date';
  select format_type(atttypid, atttypmod) into t_co   from pg_attribute where attrelid = 'public.reports'::regclass and attname = 'company';
  execute format($f$
    create or replace function public.contractor_resubmit_report(
      p_report_id text, p_photos text, p_details text,
      p_project text, p_city text, p_address text, p_date text, p_company text)
    returns integer language plpgsql security definer set search_path = public as $b$
    declare n integer;
    begin
      update public.reports
         set photos = p_photos::%s, details = p_details::%s,
             project = coalesce(nullif(p_project, ''), project::text)::%s,
             city = coalesce(nullif(p_city, ''), city::text)::%s,
             address = coalesce(nullif(p_address, ''), address::text)::%s,
             date = coalesce(nullif(p_date, ''), date::text)::%s,
             company = coalesce(nullif(p_company, ''), company::text)::%s,
             approval_status = null, approved_at = null, approved_by = null,
             approval_note = '[תוקן ונשלח מחדש] ' || coalesce(approval_note, '')
       where report_id::text = p_report_id
         and approval_status = 'rejected'
         and (user_id = auth.uid() or contractor_name = public.my_contractor());
      get diagnostics n = row_count;
      return n;
    end $b$;
  $f$, t_ph, t_det, t_proj, t_city, t_addr, t_date, t_co);
end $outer$;

revoke all on function public.contractor_resubmit_report(text, text, text, text, text, text, text, text) from public, anon;
grant execute on function public.contractor_resubmit_report(text, text, text, text, text, text, text, text) to authenticated;

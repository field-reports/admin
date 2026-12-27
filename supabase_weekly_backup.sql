-- !! 28.12 קובץ ישן, כבר הורץ. לא להריץ שוב: הוא יבטל שינויים חדשים יותר. הקובץ העדכני: supabase_backup_full.sql
-- (להקמה מחדש מאפס בלבד: מוחקים את שלוש השורות הבאות, ומריצים אחר כך את הקובץ העדכני)
do $$ begin
  raise exception 'קובץ ישן – לא הורץ ולא שונה כלום. הקובץ העדכני: supabase_backup_full.sql';
end $$;

-- גיבוי שבועי אוטומטי של כל הדיווחים (בתוך Supabase). נשמרים 8 הגיבויים האחרונים.
-- רץ כל מוצאי שבת ב-23:00 (שעון ישראל, חורף). מריצים פעם אחת: SQL Editor → מדביקים → Run. מותר להריץ שוב.
-- אם מופיעה שגיאה על pg_cron: Database → Extensions → מחפשים pg_cron → Enable, ואז מריצים שוב.
create extension if not exists pg_cron;

create table if not exists public.reports_backups (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  kind text not null default 'auto',          -- auto = שבועי, manual = "גבה עכשיו" מהאתר
  n_reports integer,
  n_locations integer,
  data jsonb
);
alter table public.reports_backups enable row level security;
drop policy if exists reports_backups_read on public.reports_backups;
create policy reports_backups_read on public.reports_backups for select to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));
revoke all on public.reports_backups from anon;
grant select on public.reports_backups to authenticated;

create or replace function public.backup_reports(p_kind text default 'manual') returns integer
language plpgsql security definer set search_path = public as $$
declare n integer; nl integer := 0; loc jsonb := '[]'::jsonb;
begin
  -- מהאתר: רק אדמין. מהמשימה המתוזמנת (בלי משתמש) – מותר.
  if auth.uid() is not null and not exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin') then
    raise exception 'admin only';
  end if;
  begin
    execute 'select count(*), coalesce(jsonb_agg(to_jsonb(s)), ''[]''::jsonb) from public.saved_locations s' into nl, loc;
  exception when undefined_table then nl := 0; loc := '[]'::jsonb;
  end;
  insert into public.reports_backups (kind, n_reports, n_locations, data)
  select coalesce(p_kind, 'manual'), count(*), nl,
         jsonb_build_object('reports', coalesce(jsonb_agg(to_jsonb(r) order by r.id), '[]'::jsonb), 'saved_locations', loc)
  from public.reports r
  returning n_reports into n;
  delete from public.reports_backups where created_at < now() - interval '56 days';
  return n;
end $$;
revoke all on function public.backup_reports(text) from public, anon;
grant execute on function public.backup_reports(text) to authenticated;

-- תזמון: כל שבת 21:00 UTC = 23:00 שעון ישראל בחורף (בקיץ 00:00)
select cron.unschedule(jobid) from cron.job where jobname = 'weekly-reports-backup';
select cron.schedule('weekly-reports-backup', '0 21 * * 6', $$select public.backup_reports('auto')$$);

-- גיבוי ראשון עכשיו, כדי לראות שזה עובד
select public.backup_reports('auto') as reports_backed_up;

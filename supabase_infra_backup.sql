-- !! 28.12 קובץ ישן, כבר הורץ. לא להריץ שוב: הוא יבטל שינויים חדשים יותר. הקובץ העדכני: supabase_backup_full.sql
-- (להקמה מחדש מאפס בלבד: מוחקים את שלוש השורות הבאות, ומריצים אחר כך את הקובץ העדכני)
do $$ begin
  raise exception 'קובץ ישן – לא הורץ ולא שונה כלום. הקובץ העדכני: supabase_backup_full.sql';
end $$;

-- 25.12 מפת התשתיות: הגנה על מחיקה + גיבוי
-- (1) מחיקת ציר: רק מנהל מערכת, גם ברמת השרת. שאר העבודה במפה (מידות, סקיצות, קלוז'רים) נשארת לכל המנהלים.
-- (2) הגיבוי השבועי כולל גם את הצירים, המידות והקלוז'רים, לצד הדיווחים והמיקומים.
-- (3) עותק של כל מפה (3 הגרסאות האחרונות). העותק נשאר גם אם הציר נמחק.
-- לא כלול: קובצי הסקיצות עצמם (PDF / תמונות). המידות שנקראו מהן כן נשמרות.
-- לא משנה ולא מוחק נתונים קיימים, חוץ מהניקוי הרגיל של גיבויים מלפני יותר מ-8 שבועות.
-- מריצים פעם אחת ב-Supabase: SQL Editor → מדביקים → Run. מותר להריץ שוב.

-- (1)
drop policy if exists "infra projects delete admin" on public.infra_projects;
create policy "infra projects delete admin" on public.infra_projects as restrictive for delete to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));

-- (3)
create table if not exists public.infra_map_copies (
  project_id  text not null,
  asset       text not null,
  name        text,
  data        jsonb not null,
  created_at  timestamptz not null default clock_timestamp(),
  primary key (project_id, asset)
);
alter table public.infra_map_copies enable row level security;
drop policy if exists "infra copies read" on public.infra_map_copies;
create policy "infra copies read" on public.infra_map_copies for select to authenticated using (public.infra_staff());
drop policy if exists "infra copies add" on public.infra_map_copies;
create policy "infra copies add" on public.infra_map_copies for insert to authenticated with check (public.infra_staff());
revoke all on public.infra_map_copies from anon, authenticated;
grant select, insert on public.infra_map_copies to authenticated;   -- אין מחיקה ואין שינוי מהאתר

create or replace function public.infra_copies_trim() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from public.infra_map_copies c where c.project_id = new.project_id and c.asset not in
    (select x.asset from public.infra_map_copies x where x.project_id = new.project_id order by x.created_at desc, x.asset limit 3);
  return null;
end $$;
revoke all on function public.infra_copies_trim() from public, anon, authenticated;
drop trigger if exists infra_copies_trim_trg on public.infra_map_copies;
create trigger infra_copies_trim_trg after insert on public.infra_map_copies for each row execute function public.infra_copies_trim();

-- (2) אותה פונקציה של הגיבוי השבועי, עם התשתיות. התזמון והכפתור "גבה עכשיו" לא משתנים
create or replace function public.backup_reports(p_kind text default 'manual') returns integer
language plpgsql security definer set search_path = public as $$
declare n integer; nl integer := 0; loc jsonb := '[]'::jsonb; ip jsonb := '[]'::jsonb; ii jsonb := '[]'::jsonb;
begin
  if auth.uid() is not null and not exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin') then
    raise exception 'admin only';
  end if;
  begin
    execute 'select count(*), coalesce(jsonb_agg(to_jsonb(s)), ''[]''::jsonb) from public.saved_locations s' into nl, loc;
  exception when undefined_table then nl := 0; loc := '[]'::jsonb;
  end;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]'::jsonb) into ip from public.infra_projects x;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]'::jsonb) into ii from public.infra_items x;
  insert into public.reports_backups (kind, n_reports, n_locations, data)
  select coalesce(p_kind, 'manual'), count(*), nl,
         jsonb_build_object('reports', coalesce(jsonb_agg(to_jsonb(r) order by r.id), '[]'::jsonb), 'saved_locations', loc,
                            'infra_projects', ip, 'infra_items', ii)
  from public.reports r
  returning n_reports into n;
  delete from public.reports_backups where created_at < now() - interval '56 days';
  return n;
end $$;
revoke all on function public.backup_reports(text) from public, anon;
grant execute on function public.backup_reports(text) to authenticated;

-- גיבוי ראשון עכשיו, ובדיקה: כמה דיווחים, צירים ושורות מפה נכנסו
select public.backup_reports('manual');
select n_reports as "דיווחים", jsonb_array_length(data -> 'infra_projects') as "צירים", jsonb_array_length(data -> 'infra_items') as "כבלים וקלוזרים"
  from public.reports_backups order by id desc limit 1;

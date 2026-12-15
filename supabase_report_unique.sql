-- 15.12: כל מספר פק"ע – שורה אחת בלבד.
-- עד היום לא הייתה בשרת חסימה על מספר פק"ע כפול, ולכן כל עריכה מהאפליקציה נשמרה כשורה נוספת (אתר הניהול הציג את החדשה).
-- הקובץ: (1) מעביר את השורות הישנות של כל מספר כפול לטבלת גיבוי reports_dup_archive (לא נמחק כלום בלי גיבוי),
--        (2) משאיר את השורה החדשה ביותר – זו שאתר הניהול מציג היום, (3) מוסיף חסימה: מספר פק"ע לא יכול להופיע פעמיים.
-- אחרי זה עריכה מהאפליקציה מעדכנת את הדיווח הקיים (contractor_edit_report) ומופיע התג "פק"ע שנערכה".
-- מריצים פעם אחת ב-Supabase: SQL Editor → מדביקים → Run. מותר להריץ שוב – בטוח.

begin;

create table if not exists public.reports_dup_archive as
  select r.*, now() as archived_at from public.reports r where false;
alter table public.reports_dup_archive enable row level security;   -- רק דרך Supabase עצמו, לא מהאתר / האפליקציה

insert into public.reports_dup_archive
  select r.*, now() from public.reports r
  where exists (select 1 from public.reports n where n.report_id = r.report_id and n.id > r.id);

delete from public.reports r
  where exists (select 1 from public.reports n where n.report_id = r.report_id and n.id > r.id);

create unique index if not exists reports_report_id_uniq on public.reports (report_id);

commit;

-- כמה שורות ישנות הועברו לגיבוי:
select count(*) as archived_rows from public.reports_dup_archive;

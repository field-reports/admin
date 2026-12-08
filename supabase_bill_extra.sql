-- טבלאות חיוב לפי חברה: עמודת תיקונים/תוספות (סכום ב-₪) לכל דיווח.
-- מריצים פעם אחת ב-Supabase: SQL Editor → מדביקים → Run.
alter table public.reports add column if not exists bill_extra numeric;
comment on column public.reports.bill_extra is 'תיקונים/תוספות לחיוב (₪) – ממולא ידנית באתר הניהול, רק מנהל';

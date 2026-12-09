-- טבלת חיוב HOT: עריכה חופשית של תאי טקסט מאתר הניהול (סוג עבודה, מיקום, מספר, הערות וכו').
-- מריצים פעם אחת ב-Supabase: SQL Editor → מדביקים → Run.
alter table public.reports add column if not exists bill_edit jsonb;
comment on column public.reports.bill_edit is 'עריכה ידנית של תאי טקסט בטבלת החיוב: {"כותרת עמודה": "טקסט"} – רק מנהל, באתר הניהול';

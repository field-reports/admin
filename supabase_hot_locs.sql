-- 14.12 מפה נפרדת לתחזוקת HOT: לכל מיקום שמור נרשמת המחלקה (ריק = אופטיקה, hotmt = תחזוקה).
-- להריץ פעם אחת ב-Supabase → SQL Editor. אפשר להריץ שוב בלי נזק.
alter table public.saved_locations add column if not exists dept text;

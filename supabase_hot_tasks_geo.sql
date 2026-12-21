-- 21.12 תחזוקת HOT: מיקום מדויק (נ.צ) לתקלה, כמו בשיבוצים של האופטיקה
-- הטכנאי מקבל כפתור Waze שמנווט בדיוק לנקודה. ההרשאות לא משתנות.
-- להריץ פעם אחת ב-Supabase → SQL Editor. אפשר להריץ שוב בלי נזק.
alter table public.hot_tasks add column if not exists lat double precision;
alter table public.hot_tasks add column if not exists lng double precision;
notify pgrst, 'reload schema';

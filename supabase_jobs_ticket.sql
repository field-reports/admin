-- 19.12 שיבוצי עבודה – מספר טיקט וסוג תקלה (עוצמות אור / Optical issue) (גרסת ניסיון)
-- להריץ פעם אחת ב-Supabase → SQL Editor (אחרי supabase_jobs.sql). אפשר להריץ שוב בלי נזק.
alter table public.jobs add column if not exists ticket text;
alter table public.jobs add column if not exists fault_type text;   -- 'עוצמות אור' / 'Optical issue' (רק בתחזוקה)
-- 20.12 מיקום לפי חברה: IBC / UNIGAEA / RIMON – גוב / עמוד / פילר + מספר ; HOT – ארונית / קלוז׳ר + מספר (נכנס מראש לדיווח)
alter table public.jobs add column if not exists loc_type text;
alter table public.jobs add column if not exists loc_num text;

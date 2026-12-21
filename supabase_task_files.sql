-- 21.12 תקלה בודדת בתחזוקת HOT: אפשר לצרף לטכנאי גם PDF ואקסל, לא רק תמונות
-- מרחיב את סוגי הקבצים המותרים בתיקייה task-photos. ההרשאות לא משתנות
-- (מנהלים מעלים, רק הטכנאי שהתקלה שויכה אליו רואה). גודל מקסימלי לקובץ: 10MB.
-- להריץ פעם אחת ב-Supabase → SQL Editor. אפשר להריץ שוב בלי נזק.
update storage.buckets
set allowed_mime_types = array[
  'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif',
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'text/csv'
]
where id = 'task-photos';

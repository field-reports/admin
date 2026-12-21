-- 21.12 סימון ידני "שותף בוואטסאפ" באתר הניהול
-- מנהל מערכת / מנהל יכול לסמן דיווח כשותף (נרשם ב-report_shares עם via = 'manual:<מי סימן>'),
-- ולבטל רק סימון ידני. שיתופים שהטכנאי עשה מהאפליקציה לא נמחקים.
-- להריץ פעם אחת ב-Supabase → SQL Editor. אפשר להריץ שוב בלי נזק.
drop policy if exists "shares delete manual staff" on public.report_shares;
create policy "shares delete manual staff" on public.report_shares for delete to authenticated
  using (public.hot_tasks_staff() and via like 'manual%');
grant delete on public.report_shares to authenticated;

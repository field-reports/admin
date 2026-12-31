-- 31.12 הידוק הרשאות. ארבעה תיקונים קטנים, אחרי בדיקה מלאה של השרת.
-- לא מוחק ולא משנה דיווחים, משתמשים או תמונות. מותר להריץ שוב. אם משהו נכשל, שום דבר לא משתנה.
-- מריצים ב-Supabase: SQL Editor → מדביקים → Run. בסוף מופיעה טבלה עם 4 שורות, ובכולן צריך להיות ✓
begin;

-- 1. fiber_assets (טבלה שלא בשימוש): עד היום כל משתמש מחובר יכול היה לקרוא. מעכשיו רק מנהלים (החוק "assets write" כולל גם קריאה)
drop policy if exists "assets read" on public.fiber_assets;

-- 2. גיבוי ידני: דורש גם אימות דו-שלבי, כמו כל פעולה אחרת של מנהל. הגיבוי האוטומטי השבועי לא מושפע
do $fix$ declare d text; a text := 'p.role = ''admin'') then'; b text := 'p.role = ''admin'' and public.mfa_ok()) then';
begin
  d := pg_get_functiondef('public.backup_reports(text)'::regprocedure);
  if position(b in d) = 0 then
    if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'פונקציית הגיבוי שונה מהצפוי. לא שיניתי כלום – שלח לקלוד את ההודעה הזו'; end if;
    execute replace(d, a, b);
  end if;
end $fix$;

-- 3. "שכחתי סיסמה" נשאר פתוח בלי התחברות, אבל רק לטקסט קצר (האפליקציה שולחת עד 120 תווים)
drop policy if exists "pwreq short text" on public.password_requests;
create policy "pwreq short text" on public.password_requests as restrictive for insert to anon, authenticated with check (length(coalesce(identifier::text, '')) between 3 and 200);

-- 4. בדיקה פנימית "האם הדיווח שייך לתחזוקה": לא נחוצה למי שלא מחובר
revoke all on function public.report_is_mt(text) from public, anon;
grant execute on function public.report_is_mt(text) to authenticated;

commit;

select 1 as "#", 'fiber_assets למנהלים בלבד' as "תיקון", case when not exists (select 1 from pg_policies where tablename = 'fiber_assets' and policyname = 'assets read') and exists (select 1 from pg_policies where tablename = 'fiber_assets' and policyname = 'assets write') then '✓' else '✕' end as "מצב"
union all select 2, 'גיבוי ידני עם אימות דו-שלבי', case when position('mfa_ok' in pg_get_functiondef('public.backup_reports(text)'::regprocedure)) > 0 then '✓' else '✕' end
union all select 3, 'שכחתי סיסמה: טקסט קצר בלבד', case when exists (select 1 from pg_policies where policyname = 'pwreq short text') then '✓' else '✕' end
union all select 4, 'בדיקה פנימית סגורה למי שלא מחובר', case when not has_function_privilege('anon', 'public.report_is_mt(text)', 'EXECUTE') and has_function_privilege('authenticated', 'public.report_is_mt(text)', 'EXECUTE') then '✓' else '✕' end
order by 1;

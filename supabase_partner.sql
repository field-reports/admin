-- 31.12 שותף לעבודה (50-50). מוסיף רק הרשאת קריאה ופונקציה אחת. לא משנה ולא מוחק דיווחים, ומותר להריץ שוב.
-- 1. שותף רואה את הדיווחים שבחרו בו, לקריאה בלבד. לתקן, למחוק או לאשר הוא לא יכול.
-- 2. האפליקציה מקבלת את רשימת שמות הטכנאים לבחירה (שם ומזהה בלבד, בלי אימייל או תפקיד).
-- מריצים ב-Supabase: SQL Editor → מדביקים → Run. בסוף מופיעות 2 שורות, ובשתיהן צריך להיות ✓
begin;

drop policy if exists "partner reads report" on public.reports;
create policy "partner reads report" on public.reports for select to authenticated
  using ((details -> 'partner' ->> 'id') = (select auth.uid())::text);

create or replace function public.partner_list() returns table (id uuid, name text)
language sql stable security definer set search_path = public as $$
  select p.id, btrim(p.contractor_name)
    from public.profiles p
   where p.role::text = 'contractor' and nullif(btrim(p.contractor_name), '') is not null
     and exists (select 1 from public.profiles me where me.id = auth.uid() and me.role::text in ('contractor', 'admin', 'manager'))
   order by 2;
$$;
revoke all on function public.partner_list() from public, anon;
grant execute on function public.partner_list() to authenticated;

commit;

select 1 as "#", 'שותף רואה דיווח משותף' as "בדיקה", case when exists (select 1 from pg_policies where tablename = 'reports' and policyname = 'partner reads report' and cmd = 'SELECT') then '✓' else '✕' end as "מצב"
union all select 2, 'רשימת טכנאים: ' || (select count(distinct btrim(contractor_name)) from public.profiles where role::text = 'contractor' and nullif(btrim(contractor_name), '') is not null) || ' שמות',
  case when has_function_privilege('authenticated', 'public.partner_list()', 'EXECUTE') and not has_function_privilege('anon', 'public.partner_list()', 'EXECUTE') then '✓' else '✕' end
order by 1;

-- 28.12 מפת התשתיות: מחיקה רק אצל אבי ואצל בן. שאר המנהלים, וגם מנהלי מערכת אחרים, עובדים במפה כרגיל בלי מחיקה.
-- מחיקת ציר נחסמת גם בשרת. שאר כפתורי המחיקה פשוט לא מוצגים למי שלא ברשימה.
-- לא משנה ולא מוחק נתונים. אם בן לא מזוהה בוודאות, הקובץ נעצר, לא משנה כלום, ומציג את שמות מנהלי המערכת.
-- מריצים פעם אחת ב-Supabase: SQL Editor → מדביקים → Run. מותר להריץ שוב. בסוף מוצגים השמות שיכולים למחוק: צריכים להיות שניים.
create table if not exists public.infra_deleters (user_id uuid primary key);
alter table public.infra_deleters enable row level security;
revoke all on public.infra_deleters from public, anon, authenticated;   -- משתנה רק מתוך Supabase

create or replace function public.infra_can_delete() returns boolean
language sql stable security definer set search_path = public as $$
  select public.infra_staff() and exists (select 1 from public.infra_deleters d where d.user_id = auth.uid());
$$;
revoke all on function public.infra_can_delete() from public, anon;
grant execute on function public.infra_can_delete() to authenticated;

do $do$
declare a uuid[]; b uuid[]; names text;
begin
  select array_agg(id) into a from public.profiles where role = 'admin' and lower(email) = 'avi@tiecom.co.il';
  select array_agg(id) into b from public.profiles where role = 'admin' and lower(coalesce(email, '')) <> 'avi@tiecom.co.il'
    and (coalesce(full_name, '') ~ '^\s*(בני|בן)(\s|$)' or coalesce(contractor_name, '') ~ '^\s*(בני|בן)(\s|$)' or coalesce(email, '') ~* '^(beni|benny|ben)([^a-z]|$)');
  if coalesce(array_length(a, 1), 0) <> 1 or coalesce(array_length(b, 1), 0) <> 1 then
    select string_agg(coalesce(nullif(full_name, ''), contractor_name, '?') || ' (' || coalesce(email, '') || ')', ', ') into names from public.profiles where role = 'admin';
    raise exception 'לא זוהו בוודאות אבי ובן, ושום דבר לא שונה. מנהלי המערכת: %', names;
  end if;
  delete from public.infra_deleters;
  insert into public.infra_deleters select unnest(a || b);
end $do$;

drop policy if exists "infra projects delete admin" on public.infra_projects;
create policy "infra projects delete admin" on public.infra_projects as restrictive for delete to authenticated
  using (public.infra_can_delete());

select coalesce(nullif(p.full_name, ''), p.contractor_name) as "יכול למחוק", p.email from public.infra_deleters d join public.profiles p on p.id = d.user_id;

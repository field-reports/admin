-- 1.1.27: שם פרויקט שמנהל תיקן באתר נשאר, גם אם הטכנאי שולח את הדיווח שוב עם השם הישן שלו.
-- מריצים פעם אחת ב-Supabase: SQL Editor → מדביקים → Run. מותר להריץ שוב – בטוח. לא משנה שום דיווח קיים.
-- חל על תיקונים שנעשים אחרי ההרצה. מנהל תמיד יכול לתקן שוב, והשם האחרון שלו הוא שנשמר.
-- ביטול: drop trigger if exists trg_keep_project on public.reports;

do $o$
declare t_id text;
begin
  select format_type(atttypid, atttypmod) into t_id from pg_attribute
   where attrelid = 'public.reports'::regclass and attname = 'id' and not attisdropped;
  execute format('create table if not exists public.report_project_fix (
    id %s primary key references public.reports(id) on delete cascade,
    project text not null, fixed_by uuid, fixed_at timestamptz not null default now())', t_id);
end $o$;
-- הטבלה פנימית: אין אליה גישה מהאתר או מהאפליקציה
alter table public.report_project_fix enable row level security;
revoke all on table public.report_project_fix from public, anon, authenticated;

create or replace function public.keep_project_fix() returns trigger
language plpgsql security definer set search_path = public as $f$
declare fixed text;
begin
  if new.project::text is not distinct from old.project::text then return new; end if;
  -- תיקון מהאתר: מנהל, ורק שם הפרויקט השתנה (הפרטים והתמונות אותו דבר)
  if new.details::text is not distinct from old.details::text
     and new.photos::text is not distinct from old.photos::text
     and exists (select 1 from profiles p where p.id = auth.uid() and p.role in ('admin', 'manager')) then
    if coalesce(new.project::text, '') <> '' then
      insert into report_project_fix (id, project, fixed_by) values (new.id, new.project::text, auth.uid())
      on conflict (id) do update set project = excluded.project, fixed_by = excluded.fixed_by, fixed_at = now();
    end if;
    return new;
  end if;
  -- כל שליחה אחרת: אם יש תיקון של מנהל – הוא נשאר
  select f.project into fixed from report_project_fix f where f.id = new.id;
  if fixed is not null then new.project := fixed; end if;
  return new;
end $f$;
revoke all on function public.keep_project_fix() from public, anon, authenticated;

drop trigger if exists trg_keep_project on public.reports;
create trigger trg_keep_project before update on public.reports
  for each row execute function public.keep_project_fix();

select 'מוכן: שם פרויקט שמנהל מתקן יישמר' as "תוצאה";

-- 31.12 וילות, עדכון 5: סידור עבודה
-- מריצים פעם אחת ב-Supabase: SQL Editor → מדביקים → Run. מותר להריץ שוב. מוסיף טבלה חדשה בלבד, לא נוגע בדיווחים, במשתמשים או באופטיקה. דורש את supabase_villa.sql.
-- סידור עבודה של וילות: שורה לכל עבודה ותאריך. נטענת מקובץ העבודות, והמנהל משבץ צוות.
-- מנהלי וילות רואים הכול. צוות רואה רק עבודות ששובצו לו, מאתמול והלאה. כתיבה רק דרך הפונקציות שלמטה.
create table if not exists public.villa_jobs (
  id         uuid primary key default gen_random_uuid(),
  work_date  date not null,
  k          text not null,                               -- מספר פנייה, או מספר לקוח כשאין פנייה: טעינה חוזרת מעדכנת ולא מכפילה
  ref_no     text not null default '', cust text not null default '',
  city       text not null default '', street text not null default '', house text not null default '', apt text not null default '',
  slot_from  text not null default '', slot_to text not null default '',
  tech       text not null default '',                    -- הטכנאי המתוזמן ב-HOT
  phones     jsonb not null default '[]'::jsonb,
  bezek      boolean not null default false,
  infra      text not null default '', need text not null default '', code text not null default '',
  user_id    uuid,                                        -- הצוות ששובץ
  note       text not null default '',                    -- הערת המנהל (למשל למה אין צוות)
  created_by text, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (work_date, k)
);
create index if not exists villa_jobs_user_idx on public.villa_jobs (user_id, work_date);
alter table public.villa_jobs enable row level security;
drop policy if exists "villa jobs read" on public.villa_jobs;
create policy "villa jobs read" on public.villa_jobs for select to authenticated
  using ((select public.villa_staff()) or (user_id = (select auth.uid()) and (select public.villa_reporter()) and work_date >= current_date - 1));
revoke all on public.villa_jobs from public, anon, authenticated;
grant select on public.villa_jobs to authenticated;

-- טעינת קובץ. עבודה שכבר קיימת באותו תאריך מתעדכנת, והשיבוץ וההערה של המנהל נשארים
create or replace function public.villa_jobs_save(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare x jsonb; c text; key text; ad integer := 0; up integer := 0; isnew boolean;
begin
  if not public.villa_staff() then raise exception 'אין הרשאה'; end if;
  if jsonb_typeof(p) is distinct from 'array' or jsonb_array_length(p) > 1000 then raise exception 'הקובץ לא תקין'; end if;
  for x in select * from jsonb_array_elements(p) loop
    c := left(trim(coalesce(x ->> 'cust', '')), 40); key := coalesce(nullif(left(trim(coalesce(x ->> 'ref', '')), 60), ''), nullif('c' || c, 'c'));
    if key is null or coalesce(x ->> 'date', '') !~ '^20\d\d-\d\d-\d\d$' then raise exception 'יש בקובץ עבודה בלי תאריך או בלי מספר'; end if;
    insert into public.villa_jobs as j (work_date, k, ref_no, cust, city, street, house, apt, slot_from, slot_to, tech, phones, bezek, infra, need, code, created_by)
    values ((x ->> 'date')::date, key, left(trim(coalesce(x ->> 'ref', '')), 60), c, left(coalesce(x ->> 'city', ''), 80), left(coalesce(x ->> 'street', ''), 120), left(coalesce(x ->> 'house', ''), 20), left(coalesce(x ->> 'apt', ''), 20),
      left(coalesce(x ->> 'from', ''), 5), left(coalesce(x ->> 'to', ''), 5), left(coalesce(x ->> 'tech', ''), 80), case when jsonb_typeof(x -> 'phones') = 'array' and jsonb_array_length(x -> 'phones') <= 6 and length((x -> 'phones')::text) < 200 then x -> 'phones' else '[]'::jsonb end,
      coalesce((x ->> 'bezek')::boolean, false), left(coalesce(x ->> 'infra', ''), 60), left(coalesce(x ->> 'need', ''), 600), left(coalesce(x ->> 'code', ''), 10), public.villa_my_name())
    on conflict (work_date, k) do update set cust = excluded.cust, city = excluded.city, street = excluded.street, house = excluded.house, apt = excluded.apt,
      slot_from = case when excluded.slot_from <> '' then excluded.slot_from else j.slot_from end, slot_to = case when excluded.slot_from <> '' then excluded.slot_to else j.slot_to end,
      tech = case when excluded.tech <> '' then excluded.tech else j.tech end, phones = excluded.phones, bezek = excluded.bezek, infra = excluded.infra, need = excluded.need, code = excluded.code, updated_at = now()
    returning (xmax = 0) into isnew;
    if isnew then ad := ad + 1; else up := up + 1; end if;
  end loop;
  return jsonb_build_object('added', ad, 'updated', up);
end $$;

-- שיבוץ צוות ועריכה של עבודה אחת. מתעדכן רק מה שנשלח
create or replace function public.villa_job_edit(p_id uuid, p jsonb) returns boolean
language plpgsql security definer set search_path = public as $$
declare u uuid := nullif(p ->> 'user_id', '')::uuid;
begin
  if not public.villa_staff() then raise exception 'אין הרשאה'; end if;
  if u is not null and not exists (select 1 from public.profiles t where t.id = u and (t.role::text in ('villa', 'villa_mgr', 'villa_admin') and not t.villa_off or t.id = auth.uid())) then raise exception 'הצוות לא פעיל'; end if;
  if exists (select 1 from unnest(array[p ->> 'from', p ->> 'to']) v where v <> '' and v !~ '^\d\d:\d\d$') then raise exception 'שעה לא תקינה'; end if;
  update public.villa_jobs set
    user_id = case when p ? 'user_id' then u else user_id end, note = case when p ? 'note' then left(trim(coalesce(p ->> 'note', '')), 300) else note end,
    slot_from = case when p ? 'from' then coalesce(p ->> 'from', '') else slot_from end, slot_to = case when p ? 'to' then coalesce(p ->> 'to', '') else slot_to end,
    tech = case when p ? 'tech' then left(trim(coalesce(p ->> 'tech', '')), 80) else tech end, bezek = case when p ? 'bezek' then coalesce((p ->> 'bezek')::boolean, false) else bezek end, updated_at = now()
   where id = p_id;
  return found;
end $$;

-- הסרת עבודות מהסידור. דיווחים לא נמחקים
create or replace function public.villa_jobs_delete(p_ids uuid[]) returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if not public.villa_staff() then raise exception 'אין הרשאה'; end if;
  delete from public.villa_jobs where id = any (p_ids); get diagnostics n = row_count; return n;
end $$;

-- הצוותים הפעילים, לבחירה בסידור
create or replace function public.villa_teams() returns table (id uuid, name text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.villa_staff() then raise exception 'אין הרשאה'; end if;
  return query select p.id, coalesce(nullif(trim(p.full_name), ''), nullif(trim(p.contractor_name), ''), p.email::text)::text from public.profiles p where p.role::text = 'villa' and not p.villa_off order by 2;
end $$;

do $do$ declare f text;
begin
  foreach f in array array['villa_jobs_save(jsonb)', 'villa_job_edit(uuid, jsonb)', 'villa_jobs_delete(uuid[])', 'villa_teams()'] loop
    execute format('revoke all on function public.%s from public, anon', f); execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $do$;
notify pgrst, 'reload schema';
select 'מוכן ✓' as "עדכון 5 – סידור עבודה";

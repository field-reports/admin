-- 30.12 מחלקת וילות: דיווחי "התקנת וילה" באתר הניהול.
-- טבלה ותיקיית תמונות חדשות ונפרדות. לא משנה ולא מוחק שום דיווח, משתמש או תמונה של האופטיקה / תחזוקה / תשתיות.
-- תפקידים חדשים: villa_admin = מנהל וילות ראשי (גיא: רואה הכול בווילות, פותח משתמשים, מוחק דיווח)
--                villa_mgr   = מנהל וילות (רואה את כל הקבלנים, מאשר / מחזיר, מעדכן מספר פנייה)
--                villa       = צוות וילות (אפליקציה בלבד, רואה רק את הדיווחים שלו)
-- קיר הפרדה: משתמשי וילות חסומים בשרת מכל טבלה אחרת. מנהל מערכת רואה הכול.
-- מריצים פעם אחת ב-Supabase: SQL Editor → מדביקים → Run. מותר להריץ שוב. בסוף מוצגת שורת סיכום.

-- (1) משתמשים
alter table public.profiles add column if not exists villa_off boolean not null default false;   -- משתמש וילות חסום

do $do$   -- מוסיפים את תפקידי הווילות לרשימת התפקידים, בלי להסיר או לשנות את הקיימים
declare c record; ty regtype; k text; v text;
begin
  select t.oid::regtype, t.typtype into ty, k from pg_attribute a join pg_type t on t.oid = a.atttypid where a.attrelid = 'public.profiles'::regclass and a.attname = 'role';
  if k = 'e' then                                              -- רשימה סגורה (enum)
    foreach v in array array['villa', 'villa_mgr', 'villa_admin'] loop
      execute format('alter type %s add value if not exists %L', ty, v);
    end loop;
  else                                                         -- עמודת טקסט, אולי עם הגבלה
    for c in select x.conname, pg_get_expr(x.conbin, x.conrelid) ex from pg_constraint x
              where x.conrelid = 'public.profiles'::regclass and x.contype = 'c'
                and (select a.attnum from pg_attribute a where a.attrelid = x.conrelid and a.attname = 'role') = any (x.conkey)
                and pg_get_expr(x.conbin, x.conrelid) not like '%villa_admin%' loop
      execute format('alter table public.profiles drop constraint %I', c.conname);
      execute format('alter table public.profiles add constraint %I check ((%s) or role in (''villa'', ''villa_mgr'', ''villa_admin''))', c.conname, c.ex);
    end loop;
  end if;
end $do$;

create or replace function public.is_villa_user() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role::text in ('villa', 'villa_mgr', 'villa_admin'));
$$;
-- מי שולח דיווח מהאפליקציה
create or replace function public.villa_reporter() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and (p.role::text = 'admin' or (p.role::text in ('villa', 'villa_mgr', 'villa_admin') and not p.villa_off)));
$$;
-- מי נכנס לאתר: רק אחרי אימות דו-שלבי
create or replace function public.villa_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
     and exists (select 1 from public.profiles p where p.id = auth.uid() and (p.role::text = 'admin' or (p.role::text in ('villa_mgr', 'villa_admin') and not p.villa_off)));
$$;
create or replace function public.villa_lead() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
     and exists (select 1 from public.profiles p where p.id = auth.uid() and (p.role::text = 'admin' or (p.role::text = 'villa_admin' and not p.villa_off)));
$$;
create or replace function public.villa_my_name() returns text
language sql stable security definer set search_path = public as $$
  select coalesce(nullif(trim(p.full_name), ''), nullif(trim(p.contractor_name), ''), p.email::text, '') from public.profiles p where p.id = auth.uid();
$$;

-- (2) הדיווחים
create table if not exists public.villa_reports (
  id           text primary key,
  wid          uuid not null unique,                     -- מזהה פנימי קבוע לעבודה: שליחה חוזרת לא יוצרת כפילות
  user_id      uuid not null,
  contractor   text not null,                            -- נקבע בשרת לפי המשתמש, הטכנאי לא יכול לשנות
  ref_no       text,                                     -- מספר פנייה
  ref_by       text,                                     -- מי באתר עדכן אותו (ריק = הטכנאי)
  data         jsonb not null,
  photos       jsonb not null default '[]'::jsonb,
  status       text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  status_note  text,
  status_by    text,
  status_at    timestamptz,
  created_at   timestamptz not null default now(),
  edited_at    timestamptz,
  updated_at   timestamptz not null default now(),
  deleted_at   timestamptz,
  deleted_by   text
);
alter table public.villa_reports add column if not exists saved_at timestamptz, add column if not exists saved_by text;   -- ה-PDF נשמר בשרת החברה: מתי ומי
create index if not exists villa_reports_user_idx on public.villa_reports (user_id);
create index if not exists villa_reports_created_idx on public.villa_reports (created_at desc);
alter table public.villa_reports enable row level security;
drop policy if exists "villa read" on public.villa_reports;
create policy "villa read" on public.villa_reports for select to authenticated
  using (deleted_at is null and ((user_id = (select auth.uid()) and (select public.villa_reporter())) or (select public.villa_staff())));
revoke all on public.villa_reports from public, anon, authenticated;
grant select on public.villa_reports to authenticated;      -- כתיבה רק דרך הפונקציות שלמטה

-- שליחת דיווח מהאפליקציה (חדש, השלמה או תיקון)
create or replace function public.villa_send(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); w uuid; o public.villa_reports; d jsonb := p -> 'data'; ph jsonb := coalesce(p -> 'photos', '[]'::jsonb);
        rid text := p ->> 'id'; rf text := nullif(left(trim(coalesce(p ->> 'ref', '')), 60), ''); ch boolean; st text;
begin
  if u is null or not public.villa_reporter() then raise exception 'אין הרשאה לשלוח דיווחי וילות'; end if;
  if rid is null or rid !~ '^\d{5}-\d{2}$' then raise exception 'מספר דיווח לא תקין'; end if;
  w := (p ->> 'wid')::uuid;
  if w is null or jsonb_typeof(d) is distinct from 'object' or jsonb_typeof(ph) <> 'array' or length(d::text) > 20000 or jsonb_array_length(ph) > 60 then raise exception 'דיווח לא תקין'; end if;
  if d ->> 'bot' is distinct from 'כן' then raise exception 'עליך לסגור את העבודה בבוט'; end if;
  if exists (select 1 from jsonb_array_elements(ph) x where coalesce(x ->> 'p', '') not like u::text || '/%') then raise exception 'תמונה לא תקינה'; end if;

  select * into o from public.villa_reports where wid = w for update;
  if found then
    if o.user_id <> u then raise exception 'הדיווח שייך למשתמש אחר'; end if;
    if o.deleted_at is not null then return jsonb_build_object('id', o.id, 'status', 'deleted'); end if;
    -- המיקום (שהושלם מאוחר יותר) ושעת הסגירה לא נחשבים שינוי שמחזיר לאישור
    ch := (o.data - 'loc' - 'closed') is distinct from (d - 'loc' - 'closed') or o.photos is distinct from ph;
    st := case when ch then 'pending' else o.status end;
    update public.villa_reports set data = d, photos = ph, status = st,
        status_note = case when ch then null else status_note end,
        status_by = case when ch then null else status_by end, status_at = case when ch then null else status_at end,
        ref_no = case when ref_by is null then coalesce(rf, ref_no) else ref_no end,
        saved_at = case when ch then null else saved_at end, saved_by = case when ch then null else saved_by end,   -- הדיווח השתנה: צריך לשמור PDF חדש
        edited_at = case when ch then now() else edited_at end, updated_at = now()
     where wid = w;
    return jsonb_build_object('id', o.id, 'status', st);
  end if;
  begin
    insert into public.villa_reports (id, wid, user_id, contractor, ref_no, data, photos) values (rid, w, u, public.villa_my_name(), rf, d, ph);
  exception when unique_violation then return jsonb_build_object('taken', true);     -- המספר תפוס: האפליקציה תגריל אחר
  end;
  return jsonb_build_object('id', rid, 'status', 'pending');
end $$;

-- אישור / החזרה לתיקון / ביטול
create or replace function public.villa_decide(p_id text, p_status text, p_note text default null) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not public.villa_staff() then raise exception 'אין הרשאה'; end if;
  if p_status not in ('approved', 'rejected', 'pending') then raise exception 'סטטוס לא תקין'; end if;
  if p_status = 'rejected' and length(trim(coalesce(p_note, ''))) = 0 then raise exception 'חובה לכתוב מה לתקן'; end if;
  update public.villa_reports set status = p_status, status_note = nullif(left(trim(coalesce(p_note, '')), 500), ''),
      status_by = case when p_status = 'pending' then null else public.villa_my_name() end,
      status_at = case when p_status = 'pending' then null else now() end, updated_at = now()
   where id = p_id and deleted_at is null;
  return found;
end $$;

create or replace function public.villa_set_ref(p_id text, p_ref text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not public.villa_staff() then raise exception 'אין הרשאה'; end if;
  update public.villa_reports set ref_no = nullif(left(trim(coalesce(p_ref, '')), 60), ''), ref_by = public.villa_my_name(), updated_at = now()
   where id = p_id and deleted_at is null;
  return found;
end $$;

-- סימון "נשמר בשרת החברה" (או ביטול הסימון), עם שם המנהל והשעה
create or replace function public.villa_saved(p_id text, p_on boolean) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not public.villa_staff() then raise exception 'אין הרשאה'; end if;
  update public.villa_reports set saved_at = case when p_on then now() end, saved_by = case when p_on then public.villa_my_name() end, updated_at = now()
   where id = p_id and deleted_at is null;
  return found;
end $$;
revoke all on function public.villa_saved(text, boolean) from public, anon;
grant execute on function public.villa_saved(text, boolean) to authenticated;

-- מחיקה: מנהל וילות ראשי או מנהל מערכת. הדיווח מוסתר ולא נמחק פיזית, כך שאפשר לשחזר מתוך Supabase
create or replace function public.villa_delete(p_id text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not public.villa_lead() then raise exception 'אין הרשאה למחוק'; end if;
  update public.villa_reports set deleted_at = now(), deleted_by = public.villa_my_name(), updated_at = now() where id = p_id and deleted_at is null;
  return found;
end $$;

-- מתקין מחק דיווח אצלו באפליקציה: הדיווח והתמונות נשארים באתר ובאקסל, ורק נרשם מתי הוא מחק. מתקין יכול לסמן רק דיווח שלו
alter table public.villa_reports add column if not exists removed_at timestamptz;
create or replace function public.villa_user_removed(p_wid uuid, p_at timestamptz default null) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.villa_reporter() then raise exception 'אין הרשאה'; end if;
  update public.villa_reports set removed_at = least(now(), greatest(coalesce(p_at, now()), created_at - interval '1 day')), updated_at = now()
   where wid = p_wid and user_id = auth.uid() and removed_at is null;
  return found;
end $$;
revoke all on function public.villa_user_removed(uuid, timestamptz) from public, anon;
grant execute on function public.villa_user_removed(uuid, timestamptz) to authenticated;

-- (3) ניהול משתמשים של וילות. מנהל וילות ראשי רואה ומשנה רק משתמשי וילות
create or replace function public.villa_users()
returns table (id uuid, email text, full_name text, role text, off boolean, reports bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.villa_lead() then raise exception 'אין הרשאה'; end if;
  return query select p.id, p.email::text, coalesce(nullif(trim(p.full_name), ''), p.contractor_name)::text, p.role::text, p.villa_off,
      (select count(*) from public.villa_reports r where r.user_id = p.id and r.deleted_at is null)
    from public.profiles p where p.role::text in ('villa', 'villa_mgr', 'villa_admin') order by p.role::text desc, 3;
end $$;

create or replace function public.villa_can_touch(target uuid) returns boolean     -- על מי מותר לפעול
language sql stable security definer set search_path = public as $$
  select public.villa_lead() and exists (select 1 from public.profiles t where t.id = target
     and (t.role::text in ('villa', 'villa_mgr') or (t.role::text = 'villa_admin' and (t.id = auth.uid() or exists (select 1 from public.profiles me where me.id = auth.uid() and me.role::text = 'admin')))));
$$;

create or replace function public.villa_user_name(target uuid, p_name text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not public.villa_can_touch(target) then raise exception 'אפשר לערוך רק משתמשי וילות'; end if;
  if length(trim(coalesce(p_name, ''))) = 0 then raise exception 'חובה למלא שם'; end if;
  update public.profiles set full_name = left(trim(p_name), 80) where profiles.id = target;
  return found;
end $$;

create or replace function public.villa_user_block(target uuid, p_off boolean) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if target = auth.uid() then raise exception 'אי אפשר לחסום את עצמך'; end if;
  if not public.villa_can_touch(target) then raise exception 'אפשר לחסום רק משתמשי וילות'; end if;
  update public.profiles set villa_off = coalesce(p_off, false) where profiles.id = target;
  return found;
end $$;

-- מחיקת משתמש וילות. הדיווחים והתמונות שלו נשארים באתר. מנהל ראשי נמחק רק ע״י מנהל מערכת, ואף אחד לא מוחק את עצמו
create or replace function public.villa_user_delete(target uuid) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if target = auth.uid() then raise exception 'אי אפשר למחוק את עצמך'; end if;
  if not public.villa_can_touch(target) then raise exception 'אפשר למחוק רק משתמשי וילות'; end if;
  delete from public.profiles where profiles.id = target;
  delete from auth.users where users.id = target;
  return found;
end $$;
revoke all on function public.villa_user_delete(uuid) from public, anon;
grant execute on function public.villa_user_delete(uuid) to authenticated;

create extension if not exists pgcrypto with schema extensions;
create or replace function public.villa_set_password(target uuid, new_password text) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.villa_can_touch(target) then raise exception 'אפשר לאפס סיסמה רק למשתמשי וילות'; end if;
  if length(coalesce(new_password, '')) < 8 then raise exception 'הסיסמה צריכה להיות לפחות 8 תווים'; end if;
  update auth.users set encrypted_password = extensions.crypt(new_password, extensions.gen_salt('bf')),
      email_confirmed_at = coalesce(email_confirmed_at, now()), updated_at = now() where id = target;
  return found;
end $$;

do $do$ declare f text;
begin
  foreach f in array array['is_villa_user()', 'villa_reporter()', 'villa_staff()', 'villa_lead()', 'villa_my_name()', 'villa_send(jsonb)', 'villa_decide(text, text, text)',
    'villa_set_ref(text, text)', 'villa_delete(text)', 'villa_users()', 'villa_can_touch(uuid)', 'villa_user_name(uuid, text)', 'villa_user_block(uuid, boolean)', 'villa_set_password(uuid, text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $do$;

-- (3ב) סידור עבודה של וילות: שורה לכל עבודה ותאריך. נטענת מקובץ העבודות, והמנהל משבץ צוות.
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

-- (4) תמונות: תיקייה פרטית. כל צוות מעלה רק לתיקייה שלו, צופים רק הוא והמנהלים של וילות
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('villa-photos', 'villa-photos', false, 10485760, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "villa photos add" on storage.objects;
create policy "villa photos add" on storage.objects for insert to authenticated
  with check (bucket_id = 'villa-photos' and (storage.foldername(name))[1] = (select auth.uid())::text and (select public.villa_reporter()));
drop policy if exists "villa photos see" on storage.objects;
create policy "villa photos see" on storage.objects for select to authenticated
  using (bucket_id = 'villa-photos' and (((storage.foldername(name))[1] = (select auth.uid())::text and (select public.villa_reporter())) or (select public.villa_staff())));

-- (5) קיר ההפרדה. מדיניות "restrictive" מצטרפת להרשאות הקיימות ולא מחליפה אותן: למי שאינו משתמש וילות – שום שינוי
drop policy if exists "villa wall files" on storage.objects;
create policy "villa wall files" on storage.objects as restrictive for all to authenticated
  using (case when bucket_id = 'villa-photos' then (select public.villa_reporter()) or (select public.villa_staff()) else not (select public.is_villa_user()) end)
  with check (case when bucket_id = 'villa-photos' then (select public.villa_reporter()) else not (select public.is_villa_user()) end);

do $do$ declare t record;
begin
  for t in select c.relname from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') and c.relname not in ('villa_reports', 'villa_jobs', 'villa_backups', 'profiles') loop
    execute format('drop policy if exists "villa wall" on public.%I', t.relname);
    execute format('create policy "villa wall" on public.%I as restrictive for all to authenticated using (not (select public.is_villa_user())) with check (not (select public.is_villa_user()))', t.relname);
  end loop;
end $do$;
-- טבלת המשתמשים: משתמש וילות רואה רק את עצמו, ולא משנה כלום ישירות
drop policy if exists "villa own profile" on public.profiles;
create policy "villa own profile" on public.profiles for select to authenticated using (id = (select auth.uid()) and (select public.is_villa_user()));
drop policy if exists "villa wall select" on public.profiles;
create policy "villa wall select" on public.profiles as restrictive for select to authenticated using (id = (select auth.uid()) or not (select public.is_villa_user()));
drop policy if exists "villa wall insert" on public.profiles;
create policy "villa wall insert" on public.profiles as restrictive for insert to authenticated with check (not (select public.is_villa_user()));
drop policy if exists "villa wall update" on public.profiles;
create policy "villa wall update" on public.profiles as restrictive for update to authenticated using (not (select public.is_villa_user())) with check (not (select public.is_villa_user()));
drop policy if exists "villa wall delete" on public.profiles;
create policy "villa wall delete" on public.profiles as restrictive for delete to authenticated using (not (select public.is_villa_user()));

-- (6) גיבוי שבועי של דיווחי הווילות (מוצאי שבת, 8 שבועות אחרונים). התמונות עצמן לא כלולות
create table if not exists public.villa_backups (id bigserial primary key, created_at timestamptz not null default now(), n integer, data jsonb);
alter table public.villa_backups enable row level security;
revoke all on public.villa_backups from public, anon, authenticated;
create or replace function public.villa_backup() returns void
language sql security definer set search_path = public as $$
  insert into public.villa_backups (n, data) select count(*), coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from public.villa_reports r;
  delete from public.villa_backups where created_at < now() - interval '56 days';
$$;
revoke all on function public.villa_backup() from public, anon, authenticated;
do $do$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'villa-weekly-backup';
    perform cron.schedule('villa-weekly-backup', '10 21 * * 6', 'select public.villa_backup()');
  end if;
end $do$;

-- סיכום: צריך להופיע "מוכן", ובעמודה האחרונה "אין"
select 'מוכן ✓' as "מחלקת וילות",
  (select count(*) from pg_policies where schemaname = 'public' and policyname = 'villa wall') as "טבלאות מופרדות",
  coalesce((select string_agg(c.relname, ', ') from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') and not c.relrowsecurity), 'אין') as "טבלאות בלי הגנה (לשלוח ל-Claude)";

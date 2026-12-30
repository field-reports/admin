-- 30.12 וילות, עדכון 2: (א) גיא יכול לפתוח משתמשים  (ב) סימון "נשמר בשרת החברה"
-- מחליף את הקובץ supabase_villa_users_fix.sql. גם אם הוא כבר הורץ – מריצים את זה, בלי נזק.
-- מריצים פעם אחת ב-Supabase: SQL Editor → מדביקים → Run. מותר להריץ שוב. לא משנה משתמשים או דיווחים קיימים. דורש את supabase_villa.sql.

-- (א)
create or replace function public.villa_user_adopt(target uuid, p_role text, p_name text) returns boolean
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); em text; ok boolean := false; k integer; old_claims text := current_setting('request.jwt.claims', true);
begin
  if not public.villa_lead() then raise exception 'אין הרשאה לפתוח משתמשים'; end if;
  if p_role not in ('villa', 'villa_mgr') or length(trim(coalesce(p_name, ''))) = 0 then raise exception 'פרטי המשתמש לא תקינים'; end if;
  -- רק חשבון שנפתח עכשיו, דרך הפונקציה, ע״י אותו מנהל. את הסימון villa_by אפשר לכתוב רק מהשרת
  select u.email into em from auth.users u where u.id = target and u.raw_app_meta_data ->> 'villa_by' = me::text and u.created_at > now() - interval '10 minutes';
  if not found then raise exception 'אפשר להגדיר רק משתמש חדש של וילות'; end if;
  for k in 1..2 loop
    begin
      if k = 2 then perform set_config('request.jwt.claims', '{}', true); end if;    -- אם הגנה קיימת מתירה שינוי תפקיד רק למנהל מערכת: השינוי נרשם כפעולת שרת
      execute format('insert into public.profiles (id, email, role, full_name) values ($1, $2, %1$L, $3)
        on conflict (id) do update set role = excluded.role, full_name = excluded.full_name, contractor_name = null, villa_off = false', p_role) using target, em, left(trim(p_name), 80);
      select p.role::text = p_role into ok from public.profiles p where p.id = target;
    exception when others then
      if k = 2 then raise; end if;
      ok := false;
    end;
    exit when ok;
  end loop;
  perform set_config('request.jwt.claims', coalesce(nullif(old_claims, ''), '{}'), true);
  if not coalesce(ok, false) then raise exception 'הגדרת התפקיד לא נשמרה'; end if;
  return true;
end $$;
revoke all on function public.villa_user_adopt(uuid, text, text) from public, anon;
grant execute on function public.villa_user_adopt(uuid, text, text) to authenticated;

-- (ב)
alter table public.villa_reports add column if not exists saved_at timestamptz, add column if not exists saved_by text;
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

notify pgrst, 'reload schema';

-- סיכום: צריך להופיע "מוכן", ובשורה של גיא "וילות – מנהל ראשי"
select 'מוכן ✓' as "עדכון וילות", coalesce((select string_agg(coalesce(p.full_name, p.email), ', ') from public.profiles p where p.role::text = 'villa_admin' and not p.villa_off), 'אין') as "מנהלי וילות ראשיים";

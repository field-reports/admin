-- 15.12: קבלן עורך פק"ע שכבר נשלחה → הדיווח באתר מתעדכן, חוזר ל"ממתין לאישור", סימון "נשמר בשרת" יורד,
-- ונשמר מה היה לפני העריכה (details.edits) כדי להציג באתר "מה השתנה".
-- מריצים פעם אחת ב-Supabase: SQL Editor → מדביקים → Run. מותר להריץ שוב – בטוח. לא משנה שום דיווח קיים.
-- דיווח שסומן "לא אושר" ממשיך לעבור דרך contractor_resubmit_report (סבב 1) – כאן רק דיווחים אחרים.
-- גרסה 2 (15.12): גם מנהל שמדווח מהאפליקציה; שליחה חוזרת בלי שינוי בפרטים (השלמת תמונות) – לא נחשבת עריכה.

do $outer$
declare t_ph text; t_det text; t_proj text; t_city text; t_addr text; t_date text; t_co text;
        has_eb boolean; has_ea boolean;
begin
  select format_type(atttypid, atttypmod) into t_ph   from pg_attribute where attrelid = 'public.reports'::regclass and attname = 'photos';
  select format_type(atttypid, atttypmod) into t_det  from pg_attribute where attrelid = 'public.reports'::regclass and attname = 'details';
  select format_type(atttypid, atttypmod) into t_proj from pg_attribute where attrelid = 'public.reports'::regclass and attname = 'project';
  select format_type(atttypid, atttypmod) into t_city from pg_attribute where attrelid = 'public.reports'::regclass and attname = 'city';
  select format_type(atttypid, atttypmod) into t_addr from pg_attribute where attrelid = 'public.reports'::regclass and attname = 'address';
  select format_type(atttypid, atttypmod) into t_date from pg_attribute where attrelid = 'public.reports'::regclass and attname = 'date';
  select format_type(atttypid, atttypmod) into t_co   from pg_attribute where attrelid = 'public.reports'::regclass and attname = 'company';
  select exists (select 1 from pg_attribute where attrelid = 'public.reports'::regclass and attname = 'exported_at' and not attisdropped) into has_ea;
  select exists (select 1 from pg_attribute where attrelid = 'public.reports'::regclass and attname = 'exported_by' and not attisdropped) into has_eb;

  execute format($f$
    create or replace function public.contractor_edit_report(
      p_report_id text, p_photos text, p_details text,
      p_project text, p_city text, p_address text, p_date text, p_company text)
    returns integer language plpgsql security definer set search_path = public as $b$
    declare n integer; old_det jsonb; new_det jsonb; ent jsonb; o record; changed boolean; mgr boolean;
    begin
      mgr := exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin', 'manager'));
      select * into o from public.reports
       where report_id::text = p_report_id
         and approval_status is distinct from 'rejected'
         and (mgr or user_id = auth.uid() or contractor_name = public.my_contractor())
       limit 1;
      if not found then return 0; end if;

      begin old_det := coalesce(o.details::text, '{}')::jsonb; exception when others then old_det := '{}'::jsonb; end;
      if jsonb_typeof(old_det) <> 'object' then old_det := '{}'::jsonb; end if;
      new_det := p_details::jsonb;
      if jsonb_typeof(new_det) <> 'object' then return 0; end if;

      -- האם באמת השתנה משהו בפרטים? (אם לא – זו רק השלמת שליחה / תמונות: מעדכנים תמונות ופרטים, בלי "נערכה" ובלי לשנות אישור)
      changed := coalesce(old_det->'lines', '[]'::jsonb) is distinct from coalesce(new_det->'lines', '[]'::jsonb)
        or coalesce(nullif(p_project, ''), o.project::text) is distinct from o.project::text
        or coalesce(nullif(p_city, ''), o.city::text) is distinct from o.city::text
        or coalesce(nullif(p_address, ''), o.address::text) is distinct from o.address::text
        or coalesce(nullif(p_date, ''), o.date::text) is distinct from o.date::text
        or coalesce(nullif(p_company, ''), o.company::text) is distinct from o.company::text;
      if not changed then
        new_det := new_det || jsonb_build_object('edits', coalesce(old_det->'edits', '[]'::jsonb));
        update public.reports set photos = p_photos::%1$s, details = new_det::text::%2$s where id = o.id;
        get diagnostics n = row_count;
        return n;
      end if;

      -- מה היה לפני העריכה (נשמרות 10 העריכות האחרונות)
      ent := jsonb_build_object(
        'at', now(), 'by', coalesce(public.my_contractor(), o.contractor_name::text, ''),
        'was_status', o.approval_status,
        'old', jsonb_build_object('lines', coalesce(old_det->'lines', '[]'::jsonb),
               'project', o.project::text, 'city', o.city::text, 'address', o.address::text,
               'date', o.date::text, 'company', o.company::text,
               'n_photos', coalesce(jsonb_array_length(case when jsonb_typeof(coalesce(o.photos::text, '[]')::jsonb) = 'array' then coalesce(o.photos::text, '[]')::jsonb end), 0)));
      new_det := new_det || jsonb_build_object('edits',
        (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
           select x from jsonb_array_elements(case when jsonb_typeof(old_det->'edits') = 'array' then old_det->'edits' else '[]'::jsonb end || jsonb_build_array(ent)) x
           offset greatest(0, jsonb_array_length(case when jsonb_typeof(old_det->'edits') = 'array' then old_det->'edits' else '[]'::jsonb end) + 1 - 10)) s));

      update public.reports
         set photos = p_photos::%1$s, details = new_det::text::%2$s,
             project = coalesce(nullif(p_project, ''), project::text)::%3$s,
             city = coalesce(nullif(p_city, ''), city::text)::%4$s,
             address = coalesce(nullif(p_address, ''), address::text)::%5$s,
             date = coalesce(nullif(p_date, ''), date::text)::%6$s,
             company = coalesce(nullif(p_company, ''), company::text)::%7$s,
             approval_status = null, approved_at = null, approved_by = null, approval_note = null
             %8$s %9$s
       where id = o.id;
      get diagnostics n = row_count;
      return n;
    end $b$;
  $f$, t_ph, t_det, t_proj, t_city, t_addr, t_date, t_co,
       case when has_ea then ', exported_at = null' else '' end,
       case when has_eb then ', exported_by = null' else '' end);
end $outer$;

revoke all on function public.contractor_edit_report(text, text, text, text, text, text, text, text) from public, anon;
grant execute on function public.contractor_edit_report(text, text, text, text, text, text, text, text) to authenticated;

-- 17.12 הודעה אישית לטכנאי (או משתמש) מסוים – במקום לכולם
-- מוסיף להודעות עמודה "target_user". הודעה אישית נשמרת עם audience = 'user' ורק המקבל שלה
-- (ומנהלי המערכת, לצורך מסך ההודעות) יכולים לראות אותה. שאר ההודעות (כולם / טכנאים / משתמשי ניהול) – בדיוק כמו קודם.
-- להריץ פעם אחת ב-Supabase → SQL Editor. אפשר להריץ שוב בלי נזק.

alter table public.announcements add column if not exists target_user uuid references public.profiles(id) on delete cascade;
create index if not exists announcements_target_idx on public.announcements (target_user);

-- אם יש מגבלה על ערכי audience – מחליפים אותה במגבלה שמכירה גם את 'user'
do $$
declare c record;
begin
  for c in
    select con.conname from pg_constraint con
    where con.conrelid = 'public.announcements'::regclass and con.contype = 'c'
      and pg_get_constraintdef(con.oid) ilike '%audience%'
  loop
    execute format('alter table public.announcements drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.announcements add constraint announcements_audience_chk
  check (audience in ('all', 'contractor', 'staff', 'user'));
alter table public.announcements drop constraint if exists announcements_target_chk;
alter table public.announcements add constraint announcements_target_chk
  check ((audience = 'user') = (target_user is not null));

-- המקבל רואה את ההודעה האישית שלו
drop policy if exists ann_personal_read on public.announcements;
create policy ann_personal_read on public.announcements
  for select to authenticated
  using (audience = 'user' and target_user = auth.uid());

-- הגנה נוספת (restrictive): הודעה אישית לא נראית לאף אחד אחר, גם אם מדיניות ישנה פתוחה יותר.
-- מנהל מערכת רואה הכל (מסך ההודעות באתר הניהול).
drop policy if exists ann_personal_only on public.announcements;
create policy ann_personal_only on public.announcements
  as restrictive for select to authenticated
  using (
    audience <> 'user'
    or target_user = auth.uid()
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
  );

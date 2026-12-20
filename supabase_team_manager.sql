-- 21.12 סבב ניקוי: "ביצועי צוות" – שיוך כל טכנאי למנהל הצוות שלו
-- עמודה חדשה בפרופיל: team_manager = מזהה המשתמש של מנהל הצוות. ממלאים במסך המשתמשים באתר הניהול.
-- מנהל צוות רואה במסך "ביצועי צוות" רק את הטכנאים שמשויכים אליו; מנהל מערכת רואה את כולם.
-- להריץ פעם אחת ב-Supabase → SQL Editor. אפשר להריץ שוב בלי נזק.

alter table public.profiles add column if not exists team_manager uuid references auth.users(id) on delete set null;
create index if not exists profiles_team_manager_idx on public.profiles (team_manager);

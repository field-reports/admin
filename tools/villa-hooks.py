#!/usr/bin/env python3
"""מחבר את מחלקת הווילות לאתר הניהול: כפתור למנהל מערכת, תפקידי וילות במסך המשתמשים, וכניסה ישירה לווילות למנהלי וילות.
בניסיון:  python3 tools/villa-hooks.py test.html       אחרי אישור:  python3 tools/villa-hooks.py index.html
"""
import sys, pathlib
f = pathlib.Path(sys.argv[1]); s = f.read_text(encoding='utf-8'); q = '?test' if 'test' in f.name else ''
if 'villa_admin' in s: sys.exit('כבר מחובר: ' + f.name)
def r(a, b):
    global s
    assert s.count(a) == 1, (s.count(a), a[:80]); s = s.replace(a, b)
r("contractor: 'קבלן' };", "contractor: 'קבלן', villa_admin: 'וילות – מנהל ראשי', villa_mgr: 'וילות – מנהל', villa: 'וילות – צוות' };   // 30.12 וילות: supabase_villa.sql")
r("  if (userRole !== 'admin' && userRole !== 'manager') {   // רק מנהלים", f"  if (userRole === 'villa_admin' || userRole === 'villa_mgr') {{ location.replace('villa/{q}'); return; }}   // 30.12 מנהלי וילות נכנסים ישר למחלקה שלהם\n  if (userRole !== 'admin' && userRole !== 'manager') {{   // רק מנהלים")
a = "          ${INFRA_ON && deptOf() !== 'hotmt'"
r(a, f"          ${{userRole === 'admin' && deptOf() !== 'hotmt' ? `<a class=\"btn\" id=\"tvil\" href=\"villa/{q}\" style=\"text-decoration:none\">🏡 וילות</a>` : ''}}\n" + a)
f.write_text(s, encoding='utf-8'); print('✅', f.name)

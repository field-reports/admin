#!/usr/bin/env python3
"""30.12 צבעי תייקום באתר הניהול של אופטיקה: הכחול של המסגרת, הכותרות והכפתורים מוחלף במג'נטה של הלוגו (אותו גוון כמו בווילות).
בניסיון:  python3 tools/brand-colors.py test.html       אחרי אישור:  python3 tools/brand-colors.py index.html
לא משתנים: צבעי סטטוס (אושר / לא אושר / ממתין), צבעי חברות ומחלקות, ומסמך ה-PDF של הדיווח.
"""
import sys, re, pathlib
f = pathlib.Path(sys.argv[1]); s = f.read_text(encoding='utf-8')
if 'tiecom-brand' in s: sys.exit('כבר מוחלף: ' + f.name)
KEEP = ('pdf-banner', 'pdfhost', 'position:sticky;top:0;z-index:2;background:#0f4c81', 'פירוט עבודות שבוצעו', "תיעוד מצולם')} (", 'const STATUS_COLOR', 'class="legend"><span><i style',
        'const DP = {', "part === 'act' ?", '.pl-st.', '.an{--c1')
def once(a, b):
    global s
    assert s.count(a) == 1, (s.count(a), a[:80]); s = s.replace(a, b)
# כפתורי התאריך המהירים אפורים, כדי שהכפתור האדום לידם יישאר ברור
once('background: rgba(37,99,235,.09) !important; color: #1d4ed8; font-weight: 700; box-shadow: none; padding: 7px 14px;', 'background: rgba(100,116,139,.12) !important; color: var(--tx-sec); font-weight: 700; box-shadow: none; padding: 7px 14px;')
once('background: rgba(37,99,235,.18) !important;', 'background: rgba(100,116,139,.22) !important;')
once(':root[data-theme=dark] .quick-dates .btn { color: #93c5fd; }', ':root[data-theme=dark] .quick-dates .btn { color: var(--tx-sec); }')
# רקע כמעט לבן, בלי גוון חזק
once('rgba(2,132,199,.13), transparent 60%', 'rgba(181,30,97,.05), transparent 60%')
once('rgba(15,76,129,.10), transparent 55%', 'rgba(181,30,97,.04), transparent 55%')
once(':root { --bg: #f3f5f9;', ':root { --bg: #f7f5f7;')
# במעבר עכבר פס הסטטוס בצד הדיווח שומר על הצבע שלו (מג'נטה דומה מדי ל"לא אושר")
once('.row:hover { background: var(--card) !important; border-color: var(--pri);', '.row:hover { background: var(--card) !important; border-block-color: var(--pri); border-inline-end-color: var(--pri);')
once('.row:hover { transform: translateY(-2px); box-shadow: var(--shadow-lg); border-color: var(--acc); }', '.row:hover { transform: translateY(-2px); box-shadow: var(--shadow-lg); }')
once('linear-gradient(135deg,#22c55e,#0ea5e9);box-shadow:0 10px 28px rgba(14,165,233,.45)', 'linear-gradient(135deg,#15803d,#16a34a);box-shadow:0 10px 28px rgba(22,163,74,.4)')
once('.k-amber { --k: #d97706;', ':root[data-theme=dark] .k-blue { --k: #f08cb8; --kbg: rgba(240,140,184,.14); }\n.k-amber { --k: #d97706;')
HEX = {'155e9c': '8d1249', '9cc9f0': 'f3a9c9', '0f4c81': 'b51e61', '0a365c': '8d1249', '0284c7': 'c93a7a', 'e0f2fe': 'fbeaf1', '2563eb': 'b51e61', '1d4ed8': '8d1249', '93c5fd': 'f3a9c9',
       '38bdf8': 'f08cb8', '7dd3fc': 'f7b3d0', '07243f': '6f0c38', '082f52': '6f0c38', '1a6aa8': 'c42e72', '0a2a4a': '6f0c38',
       '070f1c': '1c0711', '0c1a2e': '3a0c22', '12304f': '5a1235', '1e3a8a': '6f0c38'}
RGB = {(2, 132, 199): '181,30,97', (15, 76, 129): '141,18,73', (37, 99, 235): '181,30,97', (56, 189, 248): '240,140,184', (8, 47, 82): '111,12,56'}
def line(l):
    if any(k in l for k in KEEP): return l
    l = re.sub(r'#([0-9a-fA-F]{6})\b', lambda m: '#' + HEX.get(m[1].lower(), m[1]), l)
    return re.sub(r'rgba\((\d+), ?(\d+), ?(\d+),', lambda m: f'rgba({RGB[k]},' if (k := (int(m[1]), int(m[2]), int(m[3]))) in RGB else m[0], l)
s = '\n'.join(map(line, s.split('\n')))
once('<meta name="theme-color"', '<meta name="tiecom-brand" content="1">\n<meta name="theme-color"')
f.write_text(s, encoding='utf-8'); print('✅', f.name)

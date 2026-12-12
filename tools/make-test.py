#!/usr/bin/env python3
"""בונה את גרסת הניסיון של אתר הניהול, test.html, מתוך index.html.
הרצה מתיקיית admin:  python3 tools/make-test.py
כל שינוי של סבב נכנס ל-test.html; אחרי אישור – מעתיקים את השינוי ל-index.html.
ההבדל היחיד: תג סגול "גרסת ניסיון". הנתונים זהים (אותו Supabase).
"""
import pathlib

root = pathlib.Path(__file__).resolve().parent.parent
s = (root / 'index.html').read_text(encoding='utf-8')
# קיצור מסך בית נפרד לגרסת הניסיון (מניפסט, אייקון ושם משלה)
for x, y in [('<link rel="manifest" href="./manifest.webmanifest">', '<link rel="manifest" href="./manifest-test.webmanifest">'),
             ('<link rel="apple-touch-icon" href="./icon-192.png">', '<link rel="apple-touch-icon" href="./icon-test-192.png">\n<meta name="apple-mobile-web-app-title" content="ניסיון ניהול">')]:
    assert s.count(x) == 1, x
    s = s.replace(x, y)
BADGE = """<script>
window.addEventListener('load', () => {
  const t = document.createElement('div');
  t.textContent = '🧪 גרסת ניסיון';
  t.style.cssText = 'position:fixed;bottom:12px;left:12px;z-index:99998;background:#7c3aed;color:#fff;padding:6px 14px;border-radius:999px;font:700 13px Heebo,Arial,sans-serif;box-shadow:0 6px 18px rgba(124,58,237,.4);pointer-events:none';
  document.body.appendChild(t);
  document.title = 'ניסיון · ' + document.title;
});
</script>
"""
EXTRA = root / 'tools' / 'test-extra.html'
if EXTRA.exists():
    BADGE += EXTRA.read_text(encoding='utf-8')   # פיצ'רים של הסבב הנוכחי – עוברים ל-index.html רק אחרי אישור
i = s.rfind('</body>')
s = s[:i] + BADGE + s[i:]
(root / 'test.html').write_text(s, encoding='utf-8')
print('✅ test.html נבנה מתוך index.html')

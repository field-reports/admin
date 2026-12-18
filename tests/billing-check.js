/* בדיקה: חישוב החיוב מהנתונים (details.raw) מול החישוב הישן מהטקסט – על דיווחים שהטופס של האפליקציה מייצר.
   הרצה: node tests/billing-check.js [נתיב לקובץ האפליקציה] */
const fs = require('fs'), vm = require('vm'), path = require('path');
const APP = process.argv[2] || path.join(__dirname, '../../app/index.html');
const DASH = process.env.DASH || path.join(__dirname, '../index.html');
const app = fs.readFileSync(APP, 'utf8'), dash = fs.readFileSync(DASH, 'utf8');
const cut = (src, from, toFn) => { const a = src.indexOf(from); if (a < 0) throw new Error('missing ' + from); return src.slice(a, toFn(src, a)); };
const lineEnd = (s, a) => s.indexOf('\n', a);
const fnEnd = (s, a) => s.indexOf('\n}\n', a) + 3;

// האפליקציה: הטופס + lines()
const A = { S: {}, getSess: () => null }; A.window = A; vm.createContext(A);
vm.runInContext([
  cut(app, 'const vis = ', lineEnd),
  cut(app, 'const f = (k, t, l, x = {})', (s) => s.indexOf('\n', s.indexOf('const steps = () =>'))),
  cut(app, 'function lines(stateObj = S)', fnEnd),
  ';this.api={steps,lines};'].join('\n'), A);
// האתר: חישוב החיוב
const D = {}; vm.createContext(D);
vm.runInContext(fs.readFileSync(path.join(path.dirname(DASH), 'shared/rules.js'), 'utf8'), D);   // הקוד המשותף
vm.runInContext([
  cut(dash, 'function parseJ(', lineEnd), cut(dash, 'function linesOf(', lineEnd),
  cut(dash, 'const joinV = ', lineEnd), cut(dash, 'var dmy = ', lineEnd),
  cut(dash, "var WT_PNL = ", lineEnd),
  cut(dash, 'function rawOf(r)', lineEnd), cut(dash, 'function wtRow(r)', lineEnd),
  cut(dash, 'function wtRowRaw(r, d)', fnEnd), cut(dash, 'function wtRowText(r)', fnEnd),
  ';this.api={wtRowRaw,wtRowText,wtRow};'].join('\n'), D);

let seed = 777; const rnd = n => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return (((t ^ (t >>> 14)) >>> 0) % n); };
const pick = a => a[rnd(a.length)];
const val = (x, S) => { const o = typeof x.o === 'function' ? x.o() : x.o; switch (x.t) {
  case 'choice': return o && o.length ? pick(o) : undefined;
  case 'multi': return (o || []).filter(() => rnd(2));
  case 'num': return pick(['3', '8', '12', '13', '20', '24', '48', '96', '1-2', 'A12']);
  case 'count': return rnd(4);
  case 'area': case 'text': return pick(['', 'הערה', 'בדיקה 1']);
  case 'date': return '2026-12-0' + (1 + rnd(9));
  default: return pick(['תל אביב', 'רחוב הרצל', '10']);
} };
function gen() {
  const S = A.S; Object.keys(S).forEach(k => delete S[k]);
  for (let pass = 0; pass < 8; pass++) {
    A.api.steps().forEach(st => st.fields.forEach(x => {
      if (x.t === 'photo' || (x.show && !x.show(S))) return;
      if (x.t === 'rows') { const n = S[x.n] || 0; S[x.k] = Array.from({ length: n }, (_, j) => { const r = (S[x.k] || [])[j] || {}; x.cols.forEach(c => { if (r[c.k] == null) r[c.k] = val(c, S); }); return r; }); return; }
      if (S[x.k] == null || (pass > 4 && rnd(9) === 0)) S[x.k] = val(x, S);   // לפעמים משנים בחירה – נשארים ערכים ישנים בשדות מוסתרים
    }));
  }
  return JSON.parse(JSON.stringify(S));
}
let n = 0, bad = 0, withQty = 0, fixedLoc = 0;
for (let t = 0; t < 40000; t++) {
  const st = gen(), { out, raw } = A.api.lines(st);
  const r = { date: st.date, contractor_name: 'קבלן', company: st.co, project: 'פ', city: st.city, address: 'כתובת', details: { lines: out.map(l => [l[0], l[1]]), raw } };
  const ta = D.api.wtRowText(r), tb = D.api.wtRow(r); n++;
  // שיפור מכוון: ב-HOT הקמות קלוז׳ר הכותרת היא "מספר קלוז׳ר (הוט)", והחישוב מהטקסט פספס את המספר בעמודת המיקום
  if (st.co === 'HOT' && st.ks === 'קלוז׳ר' && ta[7] !== tb[7] && String(tb[7]).startsWith(String(ta[7]) + ' ')) { fixedLoc++; ta[7] = tb[7]; }
  const a = JSON.stringify(ta), b = JSON.stringify(tb);
  if (JSON.parse(b).slice(8, 20).some(Boolean)) withQty++;
  if (a !== b && bad++ < 6) console.log('DIFF', st.co, st.wk, st.ks || st.sub, '\n text:', a, '\n raw :', b);
}
if (fixedLoc) console.log(`שיפור: ${fixedLoc} דיווחי HOT קלוז׳ר מקבלים עכשיו את מספר הקלוז׳ר בעמודת המיקום`);
console.log(bad ? `הבדלים: ${bad} מתוך ${n}` : `OK: ${n} דיווחים (${withQty} עם כמויות) – החישוב מהנתונים זהה לחישוב מהטקסט`);
process.exit(bad ? 1 : 0);

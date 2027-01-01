/* ===== 1.1.27 מילוי אוטומטי של קובצי HOT (הקבצים של גל) – בניסיון =====
   בוחרים קובץ אחד או כמה, רואים מה יתמלא, מאשרים ושומרים לאותו קובץ.
   • נכנסים רק דיווחים שסומנו "נשמר בשרת", גם אם לא אושרו או הוחזרו לתיקון (המדידה היא לפי יום השחרור).
   • תאריך שחרור = יום הספירה של סגירת היום. תאריך התקנה = תאריך הביצוע של דיווח ההתקנה.
   • ממלאים רק תאים ריקים. יח״ד נלקחות מהתכנון שבקובץ, והמספר של הטכנאי משמש לבדיקה בלבד.
   • עורכים את ה-XML של הגיליון עצמו, ולכן עיצוב, הערות, סינון ועמודות מוסתרות נשארים כמו שהיו. */
(function (root) {
  const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const hn = s => String(s == null ? '' : s).replace(/["״”“'׳]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
  const colN = a => { let n = 0; for (const c of a) n = n * 26 + c.charCodeAt(0) - 64; return n; };
  const colL = n => { let s = ''; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = (n - 1 - m) / 26; } return s; };
  const kids = (e, n) => [...e.childNodes].filter(x => x.nodeType === 1 && x.localName === n);
  const all = (e, n) => [...e.getElementsByTagNameNS('*', n)];
  const serial = k => Math.round((Date.parse(k + 'T00:00:00Z') - Date.UTC(1899, 11, 30)) / 864e5);
  const unserial = n => new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 864e5).toISOString().slice(0, 10);
  // מספר ארונית: 113-1 / 113.1 / 113 - 1 – אותו דבר
  const cabKey = v => String(v == null ? '' : v).toUpperCase().replace(/[\u200e\u200f\s]/g, '').replace(/[–—־_./]/g, '-').split('-').map(x => x.replace(/^0+(?=\d)/, '')).join('-');
  const code = v => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const core = v => code(v).replace(/^G[A-Z](?=[A-Z]{2,}\d)/, '').replace(/^G[A-Z](?=[A-Z]*\d{4,})/, '');
  const street = v => String(v || '').replace(/["'״׳’`.,]/g, '').replace(/[-–—־]/g, ' ').replace(/\d+\s*[א-ת]?(?=\s|$)/g, ' ').replace(/(^|\s)(רחוב|רח|שדרות|שד)(?=\s)/g, ' ').replace(/\s+/g, ' ').trim();
  const ed = (a, b) => { let p = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); p = q; } return p[b.length]; };

  // הכותרות של חלק האופטיקה, לפי הסדר. כל אחת נמצאת אחרי קודמתה (יש בקובץ כותרות כפולות)
  const OPT = [['inst', /^תאריך התקנת ארונית/], ['who', /^מתקין/], ['side', /^פנימי ?\/ ?חיצוני/], ['place', /^מיקום ארון/], ['addr', /^כתובת ארונית/], ['cab', /^מספר ארונית/], ['v', /^optic install/], ['sig', /^signal/],
    ['hh', /^בתי אב ?- ?אופטיקה/], ['rel', /^finish date/], ['note', /^comm?m?ants?|^comments?/], ['side2', /^(חיצוני ?\/ ?פנימי|פנימי ?\/ ?חיצוני)/], ['ont', /^צבד/], ['pic', /^(תמונה|נשלחו? תמונ)/]];
  const OPT_HE = { inst: 'תאריך התקנת ארונית', who: 'מתקין', side: 'פנימי/חיצוני', place: 'מיקום ארון', addr: 'כתובת ארונית', cab: 'מספר ארונית', v: 'Optic install', sig: 'Signal', hh: 'בתי אב - אופטיקה', rel: 'Finish Date', note: 'commants', side2: 'חיצוני/פנימי', ont: 'צב״ד', pic: 'תמונה' };

  // בלי אלה אי אפשר למלא. שאר העמודות – אם אין בקובץ, פשוט לא ממלאים אותן
  const MUST = ['inst', 'v', 'sig', 'hh', 'rel'];

  async function open(buf, JSZip) {
    let zip; try { zip = await JSZip.loadAsync(buf); } catch (e) { throw Error('זה לא קובץ אקסל תקין (xlsx)'); }
    const xml = async p => { const f = zip.file(p); return f ? new DOMParser().parseFromString(await f.async('string'), 'application/xml') : null; };
    const wb = await xml('xl/workbook.xml'), rel = await xml('xl/_rels/workbook.xml.rels'); if (!wb || !rel) throw Error('זה לא קובץ אקסל תקין (xlsx)');
    const SS = await xml('xl/sharedStrings.xml'), ss = SS ? kids(SS.documentElement, 'si').map(si => all(si, 't').filter(t => t.parentNode.localName !== 'rPh').map(t => t.textContent).join('')) : [];
    const st = await xml('xl/styles.xml'), d1904 = all(wb, 'workbookPr').some(x => /^(1|true)$/.test(x.getAttribute('date1904') || ''));
    if (d1904) throw Error('הקובץ שומר תאריכים בשיטה של מק ישן, ולכן לא נגעתי בו');
    const relT = Object.fromEntries(all(rel, 'Relationship').map(r => [r.getAttribute('Id'), r.getAttribute('Target')]));
    let why = '';
    for (const s of all(wb, 'sheet')) {
      const id = s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') || s.getAttribute('r:id'), t = relT[id] || '', path = t[0] === '/' ? t.slice(1) : 'xl/' + t, doc = await xml(path);
      if (!doc || !all(doc, 'sheetData').length) continue;
      const W = { zip, doc, path, st, wb, ss, name: s.getAttribute('name') }; index(W);
      const m = columns(W); if (m.col) { Object.assign(W, m); rows(W); return W; } if (m.miss && !why) why = m.miss;
    }
    throw Error(why ? 'חסרות בקובץ העמודות: ' + why : 'לא נמצאו בקובץ הכותרות המוכרות (AREA, ARRIVER, יחידות דיור…)');
  }
  function index(W) {
    W.sd = all(W.doc, 'sheetData')[0]; W.rows = new Map(); W.cells = new Map();
    let rn = 0; for (const r of kids(W.sd, 'row')) { rn = +r.getAttribute('r') || rn + 1; W.rows.set(rn, r); let cn = 0; for (const c of kids(r, 'c')) { const a = c.getAttribute('r'); cn = a ? colN(a.replace(/\d+/g, '')) : cn + 1; W.cells.set(rn + ':' + cn, c); } }
    W.merged = new Map(); all(W.doc, 'mergeCell').forEach(m => { const q = /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/.exec(m.getAttribute('ref') || ''); if (!q) return; const c0 = colN(q[1]), c1 = colN(q[3]); for (let r = +q[2]; r <= +q[4]; r++) for (let c = c0; c <= c1; c++) if (r !== +q[2] || c !== c0) W.merged.set(r + ':' + c, +q[2] + ':' + c0); });
  }
  const rawVal = (W, c) => { if (!c) return ''; const t = c.getAttribute('t'), v = kids(c, 'v')[0]; if (t === 'inlineStr') return all(c, 't').map(x => x.textContent).join(''); if (!v) return kids(c, 'f').length ? '\u0000' : ''; return t === 's' ? W.ss[+v.textContent] ?? '' : t === 'str' || t === 'b' || t === 'e' ? v.textContent : +v.textContent; };
  const val = (W, r, c) => { const k = r + ':' + c; return rawVal(W, W.cells.get(W.merged.get(k) || k)); };
  const blank = v => v === '' || v == null || String(v).trim() === '';
  function columns(W) {
    for (const r of [...W.rows.keys()].slice(0, 15)) {
      const H = []; for (let c = 1; c <= 120; c++) H[c] = hn(val(W, r, c));
      const f = (re, from = 1) => { for (let c = from; c < H.length; c++) if (re.test(H[c])) return c; return 0; };
      const area = f(/^area$/), g = f(/^arriver$/), lu = f(/^יחידות דיור/); if (!area || !g || !lu) continue;
      const col = { area, g, lu, addrP: f(/^כתובת ארונית/), street: f(/^שם רחוב/) }, miss = [], RE = Object.fromEntries(OPT); let at = Math.max(g, lu) + 1;
      for (const k of MUST) { const c = f(RE[k], at); if (!c) { miss.push(OPT_HE[k]); continue; } col[k] = c; at = c + 1; }
      if (miss.length) return { miss: miss.join(', ') };
      // עמודה לא חובה מחפשים רק בין שתי עמודות החובה שסביבה, כדי לא להתבלבל עם כותרת זהה במקום אחר
      const none = []; let lo = 0; OPT.forEach(([k, re], i) => { if (MUST.includes(k)) { lo = col[k]; return; } const nx = OPT.slice(i).find(x => MUST.includes(x[0]));
        if (!nx) { const c = f(re, col.sig + 1); if (c && c < Math.max(col.rel, col.hh) + 15) col[k] = c; else none.push(OPT_HE[k]); return; }   // אלה שאחרי Signal – בכל סדר
        const hi = col[nx[0]], c = f(re, lo + 1); if (c && c < hi) { col[k] = c; lo = c; } else none.push(OPT_HE[k]); });
      // UNIQ ID: אם יש כמה עמודות, האחרונה היא המעודכנת
      for (let c = 1; c < col.inst; c++) if (/^uniq id/.test(H[c])) col.uid = c;
      return { col, head: r, none };
    }
    return {};
  }
  function rows(W) {
    const C = W.col, cab = new Map(), areas = new Map(); W.plan = 0; W.done = 0;
    for (const r of W.rows.keys()) {
      if (r <= W.head) continue; const a = val(W, r, C.area), g = val(W, r, C.g), u = val(W, r, C.lu); if (!blank(a)) areas.set(String(a).trim(), (areas.get(String(a).trim()) || 0) + 1);
      if (blank(g) || blank(u) || !(+u >= 0)) continue; if (String(g).includes('/')) { W.plan += +u; if (!blank(val(W, r, C.rel))) W.done += +val(W, r, C.hh) || 0; continue; }   // 103-4P/103-4: ארונית שבוטלה, גל משאירה ריק
         // שורות כבל בין קלוז׳רים – בלי יח״ד, לא נוגעים
      const k = cabKey(g), o = cab.get(k) || { k, g: String(g).trim(), rows: [], skip: [], rel: 0, plan: 0, streets: new Set(), addr: '' }; const h = val(W, r, C.hh), rel = !blank(val(W, r, C.rel)), id = C.uid ? String(val(W, r, C.uid)).trim() : ''; W.plan += +u; if (rel) { o.rel++; if (+h > 0) W.done += +h; }
      // בית בלי UNIQ ID (כתוב חסר או N/A) – גל לא רושמת אותו כמשוחרר, ולכן לא ממלאים
      if (!rel && (id === 'חסר' || /^#?N\/A$/i.test(id))) { o.skip.push(r); W.noId = (W.noId || 0) + +u; } else { o.rows.push(r); o.plan += +u; }
      [val(W, r, C.addrP), val(W, r, C.street)].forEach((x, i) => { if (i < 1 && !o.addr && !blank(x)) o.addr = String(x).trim(); const s = street(x); if (s) o.streets.add(s); }); cab.set(k, o);
    }
    W.cab = cab; W.areas = [...areas].sort((a, b) => b[1] - a[1]).map(x => x[0]); W.area = W.areas.join(' + ');
  }

  /* התאמת דיווח לקובץ: 2 = בטוח (הקוד כתוב בשם הפרויקט), 1 = לאישור גל, 0 = לא שייך */
  const REAL = /[A-Z]{2,}[A-Z]*\d{4,}/;
  function match(W, R) {
    const p = code(R.project), up = String(R.project || '').toUpperCase(), parts = W.areas.map(a => { const q = /^(.*\d{4,})\s*[-–_/]\s*(\d{1,2})$/.exec(a.toUpperCase()); return { b: core(q ? q[1] : a), s: q ? +q[2] : 0 }; }).filter(x => x.b.length > 4), mine = parts.map(x => x.b);
    const hit = parts.filter(x => p.includes(x.b));   // מתחם שמחולק לחלקים (1201-1, 1201-2): הטכנאי לא תמיד כותב את החלק
    if (hit.length) { const q = new RegExp(/\d+$/.exec(hit[0].b)?.[0] + '\\s*[-–_/]\\s*(\\d{1,2})(?!\\d)').exec(up); return q && hit.every(x => x.s) && !hit.some(x => x.s === +q[1]) ? 1 : 2; }
    const o = W.cab.get(R.cab), st = !!o && !!R.street && [...o.streets].some(s => s === R.street || s.length > 3 && (s.includes(R.street) || R.street.includes(s)) && R.street.length > 3);
    const pc = core(R.project), near = pc.length > 4 && mine.some(c => { const d = ed(pc, c); return d <= 1 || d === 2 && st; });
    if (near) return 1; if (REAL.test(p)) return 0;   // קוד ברור של מתחם אחר
    return st ? 1 : 0;
  }
  /* L = דיווחים מנורמלים (norm). מחזיר מה ייכתב בכל ארונית */
  function plan(W, L) {
    const C = W.col, by = new Map(), lost = [], wait = [], odd = [];
    for (const R of L) { const m = match(W, R); if (!m) { if (W.cab.has(R.cab) && (R.test || !REAL.test(code(R.project)))) odd.push(R); continue; } if (!W.cab.has(R.cab)) { if (m === 2) lost.push(R); continue; } if (!R.saved) { wait.push(R); continue; } const a = by.get(R.cab) || []; a.push({ ...R, m }); by.set(R.cab, a); }
    const out = []; for (const [k, a] of by) {
      const o = W.cab.get(k), first = (x, key) => x.sort((p, q) => (q.m - p.m) || (p.back - q.back) || (p[key] < q[key] ? -1 : 1))[0];
      const I = first(a.filter(x => x.install), 'date'), A = first(a.filter(x => x.act), 'rel'), S = I || A; if (!S) continue;
      const put = { who: I?.who, inst: I?.date, side: S.side, place: S.place, addr: S.addr, cab: o.g, v: 'V', note: o.g, side2: S.side, pic: a.some(x => x.photos) ? 'כן' : '' };
      if (A) Object.assign(put, { sig: A.light, hh: 'plan', rel: A.rel, ont: A.ont ? 'כן' : '' });
      const cells = [], diff = []; for (const r of o.rows) for (const key in put) { if (!C[key]) continue; let v = put[key]; if (key === 'hh') v = +val(W, r, C.lu); if (v === '' || v == null) continue; const ck = r + ':' + C[key]; if (W.merged.has(ck)) continue; const cur = val(W, r, C[key]);
        if (blank(cur)) cells.push({ r, c: C[key], key, v }); else if (['sig', 'rel', 'hh', 'inst'].includes(key)) { const same = key === 'rel' || key === 'inst' ? (typeof cur === 'number' ? unserial(cur) === v : false) : +cur === +v; if (!same && !diff.some(d => d.key === key)) diff.push({ key, cur: (key === 'rel' || key === 'inst') && typeof cur === 'number' ? unserial(cur) : String(cur), v }); } }
      const warn = []; if (A) { if (A.light === '') { if (o.rows.some(r => blank(val(W, r, C.sig)))) warn.push('אין עוצמת אור בדיווח. יש להשלים לפי תמונת הצב״ד'); } else if (A.light > -17 || A.light < -23) warn.push('עוצמה מחוץ לטווח של HOT (17- עד 23-)');
        if (A.units && o.rows.length && A.units !== o.plan && !A.back) warn.push(`הטכנאי רשם ${A.units} יח״ד, ובתכנון ${o.plan}`); if (!I && o.rows.some(r => blank(val(W, r, C.inst)))) warn.push('אין דיווח התקנה, לכן תאריך ההתקנה והמתקין נשארים ריקים'); }
      const nA = a.filter(x => x.act).length; if (nA > 1) warn.push(`${nA} דיווחי הפעלה לאותה ארונית. נלקח הראשון (${A.id})`);
      const empty = o.rows.filter(r => blank(val(W, r, C.rel))).length, part = o.rel > 0 && empty > 0 && !!A; if (part) warn.push(`הארונית כבר שוחררה בקובץ, ונשאר${empty === 1 ? ' בה בית אחד ריק' : 'ו בה ' + empty + ' בתים ריקים'}. סמני רק אם צריך להשלים`);
      if (o.skip.length) warn.push(`${o.skip.length === 1 ? 'בית אחד בלי UNIQ ID, ולכן לא ימולא' : o.skip.length + ' בתים בלי UNIQ ID, ולכן לא ימולאו'}`);
      const sure = S.m === 2 && (!A || A.m === 2); out.push({ k, g: o.g, addr: S.addr || o.addr, units: o.plan, I, A, cells, diff, warn, sure, on: sure && !part, proj: (A || I).project, newRel: A ? cells.filter(c => c.key === 'hh').reduce((s, c) => s + c.v, 0) : 0 });
    }
    const q = (x, y) => x.k.localeCompare(y.k, 'en', { numeric: true }); return { list: out.filter(x => x.cells.length).sort(q), full: out.filter(x => !x.cells.length).sort(q), lost, wait, odd };
  }

  /* ---- כתיבה ---- */
  function dateStyle(W, s) {
    W.ds ??= new Map(); if (W.ds.has(s)) return W.ds.get(s);
    const xfs = all(W.st, 'cellXfs')[0], L = kids(xfs, 'xf'), x = L[s] || L[0], id = +x.getAttribute('numFmtId'), nf = all(W.st, 'numFmt').find(n => +n.getAttribute('numFmtId') === id);
    let o = s; if (!(id >= 14 && id <= 17 || id === 22 || nf && /[dy]/i.test(nf.getAttribute('formatCode').replace(/\[[^\]]*\]|"[^"]*"/g, '')))) { const n = x.cloneNode(true); n.setAttribute('numFmtId', '14'); n.setAttribute('applyNumberFormat', '1'); xfs.appendChild(n); o = L.length; xfs.setAttribute('count', String(L.length + 1)); W.stCh = true; }
    W.ds.set(s, o); return o;
  }
  function write(W, { r, c, key, v }) {
    const d = W.doc, k = r + ':' + c; let e = W.cells.get(k);
    if (!e) { const row = W.rows.get(r); e = d.createElementNS(NS, 'c'); e.setAttribute('r', colL(c) + r); const nx = kids(row, 'c').find(x => colN((x.getAttribute('r') || '').replace(/\d+/g, '')) > c); row.insertBefore(e, nx || null);
      // תא שלא היה קיים: העיצוב של אותה עמודה בשורה אחרת
      const like = [...W.cells].find(([q, x]) => +q.split(':')[1] === c && +q.split(':')[0] > W.head && x.getAttribute('s')); if (like) e.setAttribute('s', like[1].getAttribute('s')); W.cells.set(k, e); }
    while (e.firstChild) e.removeChild(e.firstChild); e.removeAttribute('t');
    const num = n => { const x = d.createElementNS(NS, 'v'); x.textContent = String(n); e.appendChild(x); };
    if (key === 'inst' || key === 'rel') { e.setAttribute('s', String(dateStyle(W, +(e.getAttribute('s') || 0)))); num(serial(v)); }
    else if (typeof v === 'number') num(v);
    else { e.setAttribute('t', 'inlineStr'); const i = d.createElementNS(NS, 'is'), t = d.createElementNS(NS, 't'); t.textContent = v; i.appendChild(t); e.appendChild(i); }
  }
  async function build(W, cells) {
    cells.forEach(c => write(W, c)); const ser = x => { const s = new XMLSerializer().serializeToString(x); return /^<\?xml/.test(s) ? s : '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' + s; };
    W.zip.file(W.path, ser(W.doc)); if (W.stCh) W.zip.file('xl/styles.xml', ser(W.st));
    if (all(W.doc, 'f').length) { let p = all(W.wb, 'calcPr')[0]; if (p) { p.setAttribute('fullCalcOnLoad', '1'); W.zip.file('xl/workbook.xml', ser(W.wb)); } }
    return W.zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE', compressionOptions: { level: 6 } });
  }
  const api = { open, plan, build, match, cabKey, core, street, serial, unserial, val };
  root.HotFill = api; if (typeof document === 'undefined' || typeof renderMonthly === 'undefined') return;

  /* ===== חיבור לאתר ===== */
  const line = (r, re) => { const l = linesOf(r).find(l => re.test(String(l[0] || '').trim())); return l ? String(joinV(l[1])).replace(/[\u200e\u200f]/g, '').trim() : ''; };
  const TESTING = /test\.html$/.test(location.pathname);
  function norm(r) {
    if (!/hot|הוט/i.test(String(r.company || '')) || isMtRep(r)) return null;
    const d = rawOf(r) || {}, cab = line(r, /^מספר ארונית/); if (!cab) return null;
    let act = false; try { act = (+wtRow(r)[15] || 0) > 0; } catch (e) {}
    const install = line(r, /^מה הוקם/) === 'ארונית' && line(r, /^סוג עבודה בארונית/) !== 'פתיחת ארונית'; if (!act && !install) return null;
    const ext = line(r, /^מיקום חיצוני/), side = line(r, /^מיקום ארונית/), it = line(r, /^סוג מיקום/), fl = line(r, /^קומה/), two = isCabAct(r), sv = isSaved(r), L = String(d.light ?? '').trim();
    const pics = photosOf(r), pn = pics.length || linesOf(r).some(l => /^\d+ תמונות$/.test(String(l[1] || '')));
    return { id: String(r.report_id), cab: cabKey(cab), project: String(r.project || ''), street: street(r.address), act, install, saved: sv || two && partSaved(r, 'act') || (two && !act && partSaved(r, 'cab')), test: isTestRep(r),
      date: String(r.date || '').slice(0, 10), rel: window._hotFillDay ? window._hotFillDay.day(r) : String(r.date || '').slice(0, 10), who: [r.contractor_name, partnerOf(r)].map(n => String(n || '').trim().split(/\s+/)[0]).filter(Boolean).join('-'), side, back: ext === 'עורף' ? 1 : 0,
      place: side === 'פנימי' ? (fl ? 'קומה ' + fl.replace(/^קומה\s*/, '') : it) : ext === 'אחר' ? line(r, /^פירוט/) || ext : ext, addr: String(r.address || '').trim(), light: /^-\d+(\.\d+)?$/.test(L) ? +L : '', units: act ? hotUnitsOf(r) : 0, photos: !!pn,
      ont: act && (linesOf(r).some(l => /צב[״"]ד|עוצמות/.test(String(l[0])) && /תמונות/.test(String(l[1]))) || pics.some(x => /צב[״"]ד|עוצמות/.test(String(x.category || '')))) };
  }
  let F = [], busy = false, withTest = false, ov = null, msg = '';
  const dS = k => dmy(k).slice(0, 5), isO = k => `<span dir="ltr">${esc(dmy(k))}</span>`, L$ = v => `<span dir="ltr">${esc(v)}</span>`;
  const KEY_HE = { sig: 'Signal', rel: 'תאריך שחרור', hh: 'יח״ד', inst: 'תאריך התקנה' };
  const recalc = () => { const L = reports.map(norm).filter(x => x && (withTest || !x.test)); F.forEach(f => { if (f.W && !f.done) { const off = new Map((f.P?.list || []).map(x => [x.k, x.on])); f.P = plan(f.W, L); f.P.list.forEach(x => { if (off.has(x.k)) x.on = off.get(x.k); }); } }); };
  async function load(list) {
    if (busy) return; busy = true; msg = 'קורא את הקבצים…'; draw();
    try {
      if (!(await needLibs())) throw Error('הספריות או הדיווחים לא נטענו. נסה שוב');
      if (window._hotFillDay && !(await window._hotFillDay.load())) throw Error('סגירות היום לא נטענו, ולכן אי אפשר לדעת את תאריכי השחרור. בדוק חיבור ונסה שוב');
      for (const { file, h } of list) { const f = { name: file.name, h, at: file.lastModified }; F = F.filter(x => x.name !== f.name); F.push(f);
        try { f.buf = await file.arrayBuffer(); f.W = await open(f.buf, JSZip); } catch (e) { f.err = (e && e.message) || 'הקובץ לא נקרא'; } }
      recalc(); msg = '';
    } catch (e) { msg = (e && e.message) || String(e); }
    busy = false; draw();
  }
  async function pick() {
    if (window.showOpenFilePicker) { let hs; try { hs = await showOpenFilePicker({ multiple: true, types: [{ description: 'Excel', accept: { 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'] } }] }); } catch (e) { return; }
      const a = []; for (const h of hs) { try { a.push({ h, file: await h.getFile() }); } catch (e) { showToast('הקובץ ' + h.name + ' לא נפתח'); } } return load(a); }
    const i = document.createElement('input'); i.type = 'file'; i.multiple = true; i.accept = '.xlsx'; i.onchange = () => load([...i.files].map(file => ({ file }))); i.click();
  }
  const down = (buf, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); };
  async function put(f, buf) {
    if (!f.h) { down(buf, f.name); return 'ירד למחשב'; }
    if (f.h.requestPermission && (await f.h.requestPermission({ mode: 'readwrite' })) !== 'granted') throw Error('לא ניתנה הרשאה לשמור');
    const w = await f.h.createWritable(); try { await w.write(buf); await w.close(); } catch (e) { try { await w.abort(); } catch (x) {} throw e; } f.at = (await f.h.getFile()).lastModified; return 'נשמר';
  }
  const saveErr = e => /NoModification|InvalidState|NotReadable|lock/i.test((e && e.name) + ' ' + (e && e.message)) ? 'הקובץ לא נשמר. כנראה הוא פתוח אצל מישהו. סגרו אותו ונסו שוב' : 'הקובץ לא נשמר: ' + ((e && e.message) || e);
  async function save() {
    if (busy) return; busy = true;
    for (const f of F) { const X = f.P && !f.done ? f.P.list.filter(x => x.on) : []; if (!X.length) continue; f.serr = ''; msg = 'שומר את ' + f.name + '…'; draw();
      try {
        if (f.h && (await f.h.getFile()).lastModified !== f.at) throw Error('מישהו שינה אותו מאז שנבחר. בחרו אותו שוב');
        const W = await open(f.buf, JSZip), buf = await build(W, X.flatMap(x => x.cells)); await open(buf, JSZip);   // בדיקה שהקובץ החדש נקרא לפני שמחליפים
        f.how = await put(f, buf); f.old = f.buf; f.done = { cabs: X.length, units: X.reduce((s, x) => s + x.newRel, 0) };
      } catch (e) { f.serr = saveErr(e); } }
    msg = ''; busy = false; draw();
  }
  async function undo(f) { if (busy) return; busy = true; try { if ((await f.h.getFile()).lastModified !== f.at) throw Error('הקובץ השתנה מאז השמירה, ולכן לא בוטל'); await put(f, f.old); f.done = null; f.how = ''; f.W = await open(f.buf, JSZip); recalc(); } catch (e) { f.serr = saveErr(e); } busy = false; draw(); }

  const rowH = (f, fi, x, i) => `<tr class="${x.warn.length || x.diff.length ? 'w' : ''}"><td><input type="checkbox" data-hf="${fi}:${i}" ${x.on ? 'checked' : ''} aria-label="ארונית ${esc(x.g)}"></td><td><b>${L$(x.g)}</b><small>${esc(x.addr)}</small></td><td>${x.I ? isO(x.I.date) + `<small>${esc(x.I.who)}</small>` : '–'}</td><td>${x.A ? isO(x.A.rel) : '<small>הותקנה בלי הפעלה</small>'}</td><td>${x.A && x.A.light !== '' ? L$(x.A.light) : '–'}</td><td>${x.A ? x.units : '–'}</td><td class="n">${[...(x.sure ? [] : [`בדיווח כתוב "${x.proj || 'בלי שם פרויקט'}". סמני אם זה המתחם הזה`]), ...x.warn, ...x.diff.map(d => `${KEY_HE[d.key]} בקובץ: ${/^\d{4}-/.test(d.cur) ? dmy(d.cur) : d.cur}, בדיווח: ${/^\d{4}-/.test(d.v) ? dmy(d.v) : d.v}. הקובץ לא ישתנה`)].map(t => `<div>${esc(t)}</div>`).join('')}</td></tr>`;
  const ids = a => a.map(x => `<button type="button" class="hf-id" data-hfo="${esc(x.id)}">${L$(x.cab)}</button>`).join(' ');
  const fileH = (f, fi) => {
    if (f.err) return `<section class="hf-f"><h4>${esc(f.name)}</h4><p class="bad">${esc(f.err)}. הקובץ לא השתנה.</p></section>`; if (!f.P) return '';
    const P = f.P, W = f.W, sel = P.list.filter(x => x.on), add = sel.reduce((s, x) => s + x.newRel, 0), pc = n => W.plan ? Math.min(100, n / W.plan * 100) : 0, dup = F.some(o => o !== f && o.W && o.W.area === W.area);
    return `<section class="hf-f"><div class="hf-h"><h4>${L$(W.area)}<small>${esc(f.name)}</small></h4><div class="hf-p"><span>${W.done}${add ? ` + <b>${add}</b>` : ''} מתוך ${W.plan} יח״ד</span><i><u style="width:${pc(W.done)}%"></u><s style="width:${Math.min(100 - pc(W.done), pc(add))}%"></s></i></div></div>
      ${dup ? '<p class="bad">יש עוד קובץ של אותו מתחם ברשימה. בדקי איזה מהם הנכון.</p>' : ''}${W.none.length && !f.done ? `<p class="hf-x">עמודות שאין בקובץ הזה, ולכן לא ימולאו: ${esc(W.none.join(', '))}</p>` : ''}${f.serr ? `<p class="bad">${esc(f.serr)}</p>` : ''}
      ${f.done ? `<p class="ok">✓ ${f.how}: ${f.done.cabs === 1 ? 'ארונית אחת' : f.done.cabs + ' ארוניות'}, ${f.done.units} יח״ד. ${f.h ? `<button type="button" class="btn sm" data-hfu="${fi}">בטל והחזר את הקובץ</button>` : ''}</p>`
        : P.list.length ? `<div class="hf-t"><table><thead><tr><th></th><th>ארונית</th><th>התקנה</th><th>שחרור</th><th>Signal</th><th>יח״ד</th><th>לבדיקה</th></tr></thead><tbody>${P.list.map((x, i) => rowH(f, fi, x, i)).join('')}</tbody></table></div>` : `<p><b>הקובץ נקרא בסדר, ואין מה למלא בו כרגע.</b> ${P.full.length ? 'מה שדווח ונשמר בשרת כבר כתוב בקובץ.' : P.wait.length || P.lost.length ? 'הסיבה כתובה למטה.' : 'לא נמצאו דיווחי HOT של התקנה או הפעלה עם הקוד ' + [...new Set(W.areas.map(a => core(a.replace(/(\d{4,})\s*[-–_/]\s*\d{1,2}$/, '$1'))))].map(L$).join(', ') + ' בשם הפרויקט.'}</p>`}
      ${f.done ? '' : `<div class="hf-x">${P.full.length ? `<div>${P.full.length} ארוניות מהדיווחים כבר מלאות בקובץ.</div>` : ''}${P.full.filter(x => x.diff.length).map(x => `<div class="bad">${ids([{ id: (x.A || x.I).id, cab: x.g }])} כבר מלאה, אבל שונה מהדיווח: ${x.diff.map(d => esc(`${KEY_HE[d.key]} בקובץ `) + L$(/^\d{4}-/.test(d.cur) ? dmy(d.cur) : d.cur) + esc(', בדיווח ') + L$(/^\d{4}-/.test(d.v) ? dmy(d.v) : d.v)).join('; ')}. הקובץ לא ישתנה.</div>`).join('')}${P.wait.length ? `<div>עוד לא נשמרו בשרת, ולכן לא נכנסו: ${ids(P.wait)}</div>` : ''}${P.lost.length ? `<div class="bad">ארוניות שדווחו במתחם הזה ואין להן שורה בקובץ. בדקי את מספר הארונית בדיווח: ${ids(P.lost)}</div>` : ''}${P.odd.length ? `<div>מספר הארונית קיים בקובץ, אבל שם הפרויקט בדיווח אחר. אם זה המתחם הזה, תקני את השם בדיווח: ${P.odd.slice(0, 12).map(x => ids([x]) + ` (${esc(x.project || 'בלי שם')})`).join(', ')}${P.odd.length > 12 ? ` ועוד ${P.odd.length - 12}` : ''}</div>` : ''}${W.noId ? `<div>${W.noId} יח״ד בקובץ בלי UNIQ ID. הן לא ימולאו.</div>` : ''}</div>`}</section>`; };
  function draw() {
    if (!ov) return; const y = ov.querySelector('.hf-b')?.scrollTop || 0, n = F.reduce((s, f) => s + (f.P && !f.done ? f.P.list.filter(x => x.on).length : 0), 0), nf = F.filter(f => f.P && !f.done && f.P.list.some(x => x.on)).length;
    ov.innerHTML = `<div class="dlg hf" role="dialog" aria-modal="true" aria-label="מילוי קובצי HOT"><div class="hf-top"><h3>מילוי קובצי HOT</h3><button type="button" class="btn sm" data-hfx aria-label="סגירה">✕</button></div>
      <p>נכנסים רק דיווחים שסומנו "נשמר בשרת". ממלאים רק תאים ריקים, ומה שכבר כתוב בקובץ לא משתנה. לפני השמירה ודאי שהקובץ סגור אצל כולם.</p>
      <div class="hf-a"><button type="button" class="btn ${F.length ? '' : 'pri'}" data-hfp ${busy ? 'disabled' : ''}>${F.length ? 'הוספת קבצים' : 'בחירת קבצים'}</button>${TESTING ? `<label><input type="checkbox" data-hft ${withTest ? 'checked' : ''}> כולל דיווחי בדיקה</label>` : ''}${msg ? `<span role="status">${esc(msg)}</span>` : ''}</div>
      <div class="hf-b">${F.map(fileH).join('')}</div>${F.some(f => f.W) ? `<div class="dlg-act"><button type="button" class="btn pri" data-hfs ${n && !busy ? '' : 'disabled'}>${n ? `מלא ושמור ${n === 1 ? 'ארונית אחת' : n + ' ארוניות'}${nf > 1 ? ` ב-${nf} קבצים` : ''}` : 'אין מה לשמור'}</button></div>` : ''}</div>`;
    ov.querySelector('.hf-b').scrollTop = y;
  }
  function show() {
    F = []; msg = ''; ov = document.createElement('div'); ov.className = 'dlg-ov'; ov.setAttribute('dir', 'rtl'); document.body.appendChild(ov); draw();
    const close = () => { if (busy) return; document.removeEventListener('keydown', key, true); ov.remove(); ov = null; F = []; }, key = e => { if (e.key === 'Escape' && !document.querySelector('#modal.open')) { e.stopPropagation(); close(); } };
    document.addEventListener('keydown', key, true);
    ov.onclick = e => { const q = s => e.target.closest(s); if (q('[data-hfx]')) return close(); if (q('[data-hfp]')) return pick(); if (q('[data-hfs]')) return save(); const u = q('[data-hfu]'); if (u) return undo(F[+u.dataset.hfu]); const o = q('[data-hfo]'); if (o) { try { openDetail(o.dataset.hfo); const m = document.getElementById('modal'); if (m) m.style.zIndex = 100002; } catch (x) {} } };
    ov.onchange = e => { const t = e.target; if (t.matches('[data-hft]')) { withTest = t.checked; recalc(); return draw(); } if (t.dataset.hf) { const [a, b] = t.dataset.hf.split(':'); F[+a].P.list[+b].on = t.checked; draw(); } };
  }
  api._load = load; api.show = show; api.norm = norm;
  const orig = renderMonthly;
  renderMonthly = function (...a) { const out = orig.apply(this, a); try { const x = document.getElementById('m-hotact') || document.getElementById('m-x'); if (x && !document.getElementById('m-hotfill') && deptOf() !== 'hotmt' && canApprove()) { const b = document.createElement('button'); b.className = 'btn'; b.id = 'm-hotfill'; b.type = 'button'; b.textContent = 'מילוי קובצי HOT'; b.onclick = show; x.insertAdjacentElement('beforebegin', b); b.style.marginInlineStart = 'auto'; x.style.marginInlineStart = '0'; } } catch (e) { console.error(e); } return out; };
  const css = document.createElement('style'); css.textContent = `.dlg.hf{width:min(1040px,100%);max-height:92vh;display:flex;flex-direction:column}.hf-top{display:flex;justify-content:space-between;align-items:center}.hf-a{display:flex;gap:14px;align-items:center;flex-wrap:wrap;margin-bottom:10px;font-size:14px}.hf-b{overflow:auto;flex:1;min-height:0}
.hf-f{border-top:1px solid var(--line);padding:14px 0}.hf-h{display:flex;justify-content:space-between;align-items:end;gap:12px 24px;flex-wrap:wrap;margin-bottom:8px}.hf-f h4{margin:0;font-size:17px}.hf-f h4 small{display:block;font-weight:400;font-size:13px;color:var(--tx-sec)}.hf-p{min-width:220px;font-size:14px}.hf-p i{display:flex;height:8px;border-radius:9px;background:var(--line);overflow:hidden;margin-top:5px}.hf-p u{background:#64748b}.hf-p s{background:#0e9f6e}
.hf-t{overflow-x:auto}.hf table{width:100%;border-collapse:collapse;font-size:14px}.hf th{text-align:right;font-size:12px;color:var(--tx-sec);padding:6px 8px;white-space:nowrap}.hf td{padding:8px;border-top:1px solid var(--line);vertical-align:top}.hf td small{display:block;color:var(--tx-sec)}.hf td.n{font-size:13px;color:var(--bad,#b91c1c);min-width:200px}.hf tr.w td:first-child{box-shadow:inset -3px 0 0 var(--bad,#dc2626)}.hf input[type=checkbox]{width:18px;height:18px}
.hf .bad{color:var(--bad,#b91c1c)}.hf .ok{color:var(--ok,#047857);font-weight:700}.hf-x{font-size:13px;color:var(--tx-sec);margin-top:8px;line-height:1.9}.hf-id{border:1px solid var(--line);background:none;color:inherit;border-radius:8px;padding:1px 8px;font:inherit;cursor:pointer}`; document.head.appendChild(css);
})(typeof window !== 'undefined' ? window : globalThis);

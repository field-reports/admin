/* 23.12 תשתיות: חיבור ל-Supabase עם הכניסה הקיימת של אתר הניהול (dash_session).
   אין כאן מסך כניסה: בלי כניסה תקפה (כולל אימות דו-שלבי) חוזרים לאתר הניהול. */
const Infra = (() => {
  const SB = 'https://oisozmbfaebtqicleufm.supabase.co', KEY = 'sb_publishable_8F8GsbT_3oCguIchXRwe0A_zATL1KWA', LOCK_MS = 30 * 60 * 1000;
  const TEST = /[?&]test\b/.test(location.search), HOME = '../' + (TEST ? 'test.html' : 'index.html');
  const get = k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, put = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  let S = null; try { S = JSON.parse(get('dash_session') || 'null'); } catch (e) {}
  const claims = t => { try { return JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); } catch (e) { return {}; } };
  const leave = () => { location.replace(HOME); };
  const valid = s => s && s.access_token && claims(s.access_token).aal === 'aal2';
  // נעילה אחרי 30 דקות בלי פעילות – כמו באתר
  const locked = () => { const t = +get('dash_seen') || 0; return t && Date.now() - t > LOCK_MS; };
  let last = Date.now(); ['pointerdown', 'keydown', 'touchstart'].forEach(e => addEventListener(e, () => { const t = Date.now(); if (locked()) return leave(); if (t - last > 5000) { last = t; put('dash_seen', String(t)); } }, { passive: true }));
  document.addEventListener('visibilitychange', () => { if (!document.hidden && locked()) leave(); });
  addEventListener('storage', e => { if (e.key !== 'dash_session') return; try { S = JSON.parse(e.newValue || 'null'); } catch (x) { S = null; } if (!valid(S)) leave(); });

  let refreshing = null;
  function refresh(used) {
    return refreshing ??= (async () => {
      let cur = null; try { cur = JSON.parse(get('dash_session') || 'null'); } catch (e) {}
      if (cur && cur.access_token !== used) { S = cur; return; }   // לשונית אחרת כבר חידשה
      const r = await fetch(`${SB}/auth/v1/token?grant_type=refresh_token`, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: S.refresh_token }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { if (r.status === 400 || r.status === 401 || r.status === 403) leave(); throw Error('auth'); }
      S = { access_token: j.access_token, refresh_token: j.refresh_token, email: j.user?.email || S.email }; if (!valid(S)) { leave(); throw Error('auth'); } put('dash_session', JSON.stringify(S));
    })().finally(() => { refreshing = null; });
  }
  async function api(path, o = {}, retry = true) {
    const tok = S.access_token, r = await fetch(SB + path, { ...o, headers: { apikey: KEY, Authorization: 'Bearer ' + tok, ...(typeof o.body === 'string' ? { 'Content-Type': 'application/json' } : {}), ...o.headers } });
    if (r.status === 401 && retry) { await refresh(tok); return api(path, o, false); }
    return r;
  }
  const must = async r => { if (!r.ok) { const t = await r.text().catch(() => ''); throw Object.assign(Error('שגיאה ' + r.status), { status: r.status, body: t.slice(0, 300) }); } return r; };
  const T = { projects: 'infra_projects', reports: 'infra_items' }, E = encodeURIComponent;

  const subs = [];
  async function pull(s) {
    let rows = []; for (let off = 0; ; off += 1000) { const p = await (await must(await api(`/rest/v1/${T[s.c]}?select=id,data&order=id&limit=1000&offset=${off}`))).json(); rows = rows.concat(p); if (p.length < 1000) break; }
    const k = JSON.stringify(rows); if (k === s.k) return; s.k = k; s.ok({ docs: rows.map(r => ({ id: r.id, data: () => r.data })), metadata: { fromCache: false } });
  }
  const tick = () => { if (!document.hidden) subs.forEach(s => pull(s).catch(e => s.err && s.err(e))); };
  setInterval(tick, 20000); document.addEventListener('visibilitychange', tick);
  const col = c => ({ limit: () => col(c), onSnapshot: (ok, err) => { const s = { c, ok, err }; subs.push(s); pull(s).catch(e => err && err(e)); } });
  const db = {
    collection: col,
    doc: p => { const i = p.indexOf('/'), c = p.slice(0, i), id = p.slice(i + 1); return {
      set: async d => { await must(await api(`/rest/v1/${T[c]}?on_conflict=id`, { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(c === 'reports' ? { id, project_id: d.p, data: d } : { id, data: d }) })); },
      delete: async () => { const r = await must(await api(`/rest/v1/${T[c]}?id=eq.${E(id)}`, { method: 'DELETE', headers: { Prefer: 'return=representation' } }));
        if (c === 'projects' && !(await r.json().catch(() => [])).length) throw Object.assign(Error('denied'), { status: 403 }); } }; }   // השרת חוסם בשקט מי שאינו מורשה למחוק
  };
  const ext = { 'application/json': 'json', 'application/pdf': 'pdf', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'image/heif': 'heif' };
  const files = {
    upload: async b => { const type = b.type || 'image/jpeg', id = `${type === 'application/json' ? 'maps' : 'sketches'}/${crypto.randomUUID()}.${ext[type] || 'jpg'}`; await must(await api(`/storage/v1/object/infra/${id}`, { method: 'POST', headers: { 'Content-Type': type }, body: b })); return { id }; },
    delete: async id => { await must(await api(`/storage/v1/object/infra/${id}`, { method: 'DELETE' })); },
    get: async id => must(await api(`/storage/v1/object/authenticated/infra/${id}`)),
    link: async id => { const j = await (await must(await api(`/storage/v1/object/sign/infra/${id}`, { method: 'POST', body: JSON.stringify({ expiresIn: 600 }) }))).json(); return SB + '/storage/v1' + (j.signedURL || j.signedUrl); }
  };

  // 25.12 עותק גיבוי של כל מפה (infra_map_copies). בלי הטבלה, או בלי חיבור – פשוט לא קורה כלום
  const copies = {
    have: async () => new Set((await (await must(await api('/rest/v1/infra_map_copies?select=project_id,asset&limit=1000'))).json()).map(x => x.project_id + '|' + x.asset)),
    add: async (project_id, asset, name, data) => { await must(await api('/rest/v1/infra_map_copies?on_conflict=project_id,asset', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' }, body: JSON.stringify({ project_id, asset, name, data }) })); }
  };

  /* קלוז'רים מתוך דיווחי הטכנאים באפליקציה: מספר גוב -> הדיווח. נספרת עבודת קלוז'ר (הקמות / לקוח עסקי / ציר הזנה) שהמיקום שלה "גוב".
     25.12: העבודה בשטח בוצעה גם כשהדיווח ממתין או הוחזר לתיקון, לכן כל דיווח נספר והמצב שלו מוצג (ok / rej). דיווחי בדיקה נספרים רק בגרסת הניסיון, ומסומנים ככאלה. */
  const obj = v => { if (typeof v === 'string') try { v = JSON.parse(v); } catch (e) { v = null; } return v && typeof v === 'object' ? v : {}; };
  // כבלים בדיווח: אלה שנרשמו, ובפתיחה סגירה גם הכבל הקיים שאליו חיברו (מופיע רק בניתוב)
  const cabsOf = w => { const o = (Array.isArray(w.cables) ? w.cables : []).filter(c => c && c.n).map(c => ({ n: String(c.n), t: String(c.t || '') })); (Array.isArray(w.fbs) ? w.fbs : []).forEach(s => [s && s.a, s && s.b].forEach(n => { if (n && /\d/.test(n) && !o.some(c => c.n === String(n))) o.push({ n: String(n), t: '' }); })); return o; };
  function closureOf(r) {
    const d = obj(r.details), w = d.raw; if (!w || d.dept === 'hotmt' || (d.test && !TEST)) return null;
    const wk = String(w.wk || ''), isCl = ((wk === 'הקמות' || wk === 'לקוח עסקי') && w.ks === 'קלוז׳ר') || wk === 'ציר הזנה';
    if (!isCl || w.loc !== 'גוב' || (r.company === 'HOT' && wk !== 'ציר הזנה')) return null;   // HOT הקמות: המספר הוא מספר קלוז'ר, לא גוב
    const g = String(w.locNum || '').replace(/\D/g, ''); if (g.length < 5) return null;
    return { g, id: String(r.report_id || ''), date: iso(r.date) || String(r.created_at || '').slice(0, 10), team: r.contractor_name || '', company: r.company || '', city: r.city || '', gps: d.gps && +d.gps.latitude && +d.gps.longitude ? [+(+d.gps.latitude).toFixed(6), +(+d.gps.longitude).toFixed(6)] : null, kind: String(w.ct || ''), fus: String(w.fus || '').replace(/\D/g, ''),
      cb: cabsOf(w), fq: String(w.fbq || ''), fs: (Array.isArray(w.fbs) ? w.fbs : []).map(s => s && s.at && s.b === 'אין חיבור בצד השני' ? { ...s, b: '', bt: s.at } : s).filter(s => s && s.at && s.bt), win: w.win === 'חלון' || w.win === 'כן', side: String(w.fbsd || ''), to: String(w.fbto || ''),   // win = הטכנאי סימן חלון (כן / לא = הנוסח הקודם)
       ok: r.approval_status === 'approved', rej: r.approval_status === 'rejected', test: !!d.test };
  }
  const iso = s => { s = String(s || ''); let m = /^(\d{4})-(\d\d)-(\d\d)/.exec(s); if (m) return m[0]; m = /^(\d{1,2})[./](\d{1,2})[./](\d{4})/.exec(s); return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : ''; };
  async function closures() {
    // 25.12: בלי created_at – כנראה אין עמודה כזו בטבלת הדיווחים, והשרת דוחה אז את כל הבקשה. אם עמודה אחרת תחסר, מבקשים את כל העמודות
    let cols = 'report_id,date,company,contractor_name,city,approval_status,details';
    const page = off => api(`/rest/v1/reports?select=${cols}&order=id.desc&limit=1000&offset=${off}`);
    const out = [], ids = new Set(); for (let off = 0; off < 20000; off += 1000) { let r = await page(off); if (r.status === 400 && cols !== '*') { cols = '*'; r = await page(off); } const p = await (await must(r)).json(); p.forEach(r => { ids.add(String(r.report_id || '')); const c = closureOf(r); if (c) out.push(c); }); if (p.length < 1000) break; }
    out.ids = ids;   // כל הדיווחים שקיימים באתר, גם אלה שאינם קלוז'ר: כך יודעים אם דיווח נמחק או תוקן
    return out;
  }
  async function start() {
    if (!valid(S) || locked()) { leave(); return new Promise(() => {}); } put('dash_seen', String(Date.now()));
    const r = await (await must(await api(`/rest/v1/profiles?select=role,dept&id=eq.${E(claims(S.access_token).sub)}`))).json(), u = r[0] || {};
    if (!(u.role === 'admin' || (u.role === 'manager' && u.dept !== 'hotmt'))) { leave(); return new Promise(() => {}); }
    // 28.12 מי מוחק: הרשימה infra_deleters בשרת. כל עוד supabase_infra_deleters.sql לא הורץ – מנהל מערכת, כמו קודם
    let canDel = u.role === 'admin';
    try { const q = await api('/rest/v1/rpc/infra_can_delete', { method: 'POST', body: '{}' }); if (q.ok) canDel = (await q.json()) === true; else if (q.status !== 404) canDel = false; } catch (e) { canDel = false; }
    return { db, files, canDel };
  }
  return { start, files, copies, closures, closureOf, TEST, HOME };
})();

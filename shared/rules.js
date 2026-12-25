/* ===== קוד משותף לאפליקציית השטח ולאתר הניהול =====
   מקור יחיד: הקובץ הזה (במאגר field-reports/app). אחרי שינוי מריצים: python3 tools/sync-shared.py
   הסקריפט מעתיק אותו לתוך index.html של האפליקציה ול-shared/rules.js של אתר הניהול (field-reports/admin),
   והבדיקות נכשלות אם עותק כלשהו לא זהה. */
const WK_ACT = 'הפעלה בלבד';
/* ===== טבלת חוקים לפי חברה =====
   כל ההבדלים בין החברות בטופס נמצאים כאן, במקום אחד.
   BASE = איך זה עובד אצל כולם. בכל חברה רשומים רק החריגים שלה.
   כדי לשנות משהו לחברה – משנים שורה כאן, בלי לחפש בתוך הקוד. */
const CO_BASE = {
  works: ['הקמות', 'תחזוקה', 'ציר הזנה', WK_ACT],      // סוגי עבודה במסך "סוג עבודה"
  hideWorks: [],                                         // סוג עבודה מוסתר (מוצג רק אם כבר נבחר בדיווח ישן)
  buildKinds: ['קלוז׳ר', 'ארונית', 'התקנת פנל'],         // "מה הוקם?"
  mtSubs: ['תקלות', 'הרחבות', 'העתקות'],                 // סוגי תחזוקה
  ticket: true,                                          // מספר טיקט בתקלות
  faultTypes: ['תקלת עוצמות', 'Optical issue'],          // סוג תקלה
  faultActs: ['תיקון בארונית', 'החלפת מפצל', 'החלפת Pigtail', 'פתיחת קלוז׳רים'],   // פעולות בתקלה
  cabNumRequired: false,                                 // מספר ארונית חובה
  cabLocNum: true,                                       // מספר עמוד / פילר / פעמון כשהארונית חיצונית (ב-HOT בלי – רק מספר ארונית)
  cabNumDash: false,                                     // מקף במספר ארונית (לא בתחזוקה)
  cabNumP: false,                                        // האות P במספר ארונית
  cabOpenWorks: [],                                      // סוגי עבודה שבהם בפרטי ארונית בוחרים "התקנת ארונית" / "פתיחת ארונית"
  numDash: false,                                        // מקף בשדות מספר רגילים
  clPillar: false,                                       // פילר כמיקום קלוז׳ר (בהקמות)
  bellWorks: [],                                         // סוגי עבודה שבהם יש "פעמון" כמיקום
  coClNumLabel: false,                                   // הקמות קלוז׳ר: "מספר קלוז׳ר (הוט)" במקום מספר גוב/עמוד
  cableDash: false,                                      // מקף במספר כבל
  cableAlphaWorks: [],                                   // סוגי עבודה שבהם מספר כבל כולל אנגלית
  cableLets: '',                                         // אותיות מותרות במספר כבל (חוץ מספרות ומקף)
  pillarAlpha: false,                                    // אנגלית במספר פילר של ארונית
  clWindowWorks: ['הקמות', 'ציר הזנה'],                  // 25.12 כל החברות. סוגי עבודה עם שאלת "התקנת חלון" בקלוז׳ר
  clExtraPhotos: {},                                     // תמונות קלוז׳ר נוספות לפי סוג עבודה
  openClExtraPhotos: []                                  // תמונות נוספות בפתיחת קלוז׳רים (תקלות)
};
const CO_RULES = {
  IBC: { ...CO_BASE,
    cabNumRequired: true,                                // 9.12: מספר ארונית חובה
    clPillar: true },
  HOT: { ...CO_BASE,
    hideWorks: ['תחזוקה'],                               // תחזוקת HOT – במחלקה נפרדת
    mtSubs: ['תקלות', 'הרחבות'],                         // ב-HOT אין העתקות
    cabNumRequired: true, cabNumDash: true, cabNumP: true, numDash: true,
    cabLocNum: false,                                    // 9.12: בפרטי ארונית – בלי מספר עמוד/פילר/פעמון
    clPillar: true, bellWorks: ['הקמות', WK_ACT], coClNumLabel: true,
    cabOpenWorks: ['הקמות'],                             // 10.12: הקמות ארונית – התקנה או פתיחה
    cableDash: true, cableAlphaWorks: ['ציר הזנה'], cableLets: 'INP', pillarAlpha: true },   // 13.12: מספר כבל – ספרות, מקף ו-I N P
  UNIGAEA: { ...CO_BASE,
    works: ['לקוח עסקי', 'התקנת פנל', 'תחזוקה', 'ציר הזנה'],
    buildKinds: ['קלוז׳ר', 'ארונית'],
    mtSubs: ['תקלות', 'העתקות'],
    ticket: false, faultTypes: ['תקלת עוצמות'],
    faultActs: ['תיקון בארונית', 'החלפת מפצל', 'פתיחת קלוז׳רים'],
    clWindowWorks: ['לקוח עסקי', 'ציר הזנה'],
    clExtraPhotos: { 'ציר הזנה': ['צילום מדבקת מספר UNIGAEA'] },
    openClExtraPhotos: ['צילום מדבקת מספר UNIGAEA'] },
  RIMON: { ...CO_BASE }
};
const CO_LIST = Object.keys(CO_RULES);

/* ===== חישוב סעיפי החיוב מנתוני דיווח (details.raw) =====
   משמש את האתר (טבלת העבודות, הסיכום החודשי, האקסל). d = מה שנבחר בשדות הגלויים בדיווח. */
function billQty(d) {
  const S = k => d[k] == null ? '' : String(d[k]).trim();
  const wk = S('wk') === 'הפעלות' ? WK_ACT : S('wk'), sub = S('sub'), ks = S('ks');
  const cabOpen = ks === 'ארונית' && S('cabMode') === 'פתיחת ארונית';   // HOT הקמות: פתיחת ארונית (לא התקנה)
  const type = wk === 'תחזוקה' && sub ? 'תחזוקה – ' + sub : (wk === 'הקמות' || wk === 'לקוח עסקי') && ks ? wk + ' – ' + (cabOpen ? 'פתיחת ארונית' : ks) : wk;
  const locs = [];
  const loc = S('loc');
  if (loc === 'אחר') locs.push('אחר: ' + S('locO'));
  else if (loc) locs.push((loc + ' ' + S('locNum')).trim());
  const cl = S('cl') || S('fcl');
  if (cl === 'פנימי') locs.push(S('it') || 'פנימי');
  else if (cl === 'חיצוני') {
    const ext = S('ext') || S('fext'), pole = S('extNum') || S('fPole'), oth = S('extO') || S('fextO');
    if (ext === 'עמוד') locs.push(('עמוד ' + pole).trim());
    else if (ext === 'פילר') locs.push(('פילר ' + S('extPil')).trim());
    else if (ext === 'פעמון') locs.push(('פעמון ' + S('extBell')).trim());
    else if (ext === 'אחר') locs.push('אחר: ' + oth);
    else if (ext) locs.push(ext);
  }
  let ct = S('ct'); ct = ({ 'קטן': 'התקנת קלוז׳ר קטן', 'בינוני': 'התקנת קלוז׳ר בינוני', 'גדול': 'התקנת קלוז׳ר גדול' })[ct] || ct;
  // "כמות היתוכים בקלוז׳ר" קיימת רק בשלבי הקלוז׳ר (בארונית אותו מפתח fus הוא היתוכי ארונית – לא נספר כאן)
  const isCl = ((wk === 'הקמות' || wk === 'לקוח עסקי') && ks === 'קלוז׳ר') || wk === 'ציר הזנה' || (wk === 'תחזוקה' && sub === 'העתקות');
  const fus = isCl ? (Number(S('fus')) || 0) : 0;
  const q = { type, locs, small: /קטן/.test(ct) ? 1 : 0, med: /בינוני/.test(ct) ? 1 : 0, big: /גדול/.test(ct) ? 1 : 0, open: ct === 'פתיחה סגירה' ? 1 : 0, fusion: 0 };
  if (wk === 'ציר הזנה') q.fusion += fus;
  else if (q.open && fus > 12) q.fusion += fus - 12;   // פתיחה סגירה: רק מה שמעל 12
  const num = v => { const m = /\d+/.exec(String(v == null ? '' : v)); return m ? +m[0] : 0; };
  [...(Array.isArray(d.cls) ? d.cls : []), ...(Array.isArray(d.cls2) ? d.cls2 : [])].forEach(c => {
    c = c || {}; q.open++;
    const n = num(c.fus); if (n > 12) q.fusion += n - 12;
    const i = String(c.i == null ? '' : c.i).trim(), no = String(c.n == null ? '' : c.n).trim();
    if (i && no) locs.push(i + ' ' + no); else if (!i && no) locs.push('קלוז׳ר ' + no);
  });
  const acts = Array.isArray(d.acts) ? d.acts : [];
  const cabWork = ks === 'ארונית' || wk === WK_ACT || (wk === 'תחזוקה' && acts.includes('תיקון בארונית'));
  q.cabIn = cabWork && cl === 'פנימי' ? 1 : 0; q.cabOut = cabWork && cl === 'חיצוני' ? 1 : 0;
  q.act = ['act', 'aCab', 'aSpl', 'aPig'].filter(k => d[k] === 'כולל הפעלה').length; if (wk === WK_ACT && !q.act) q.act = 1;
  q.pnl = S('pnlSize');
  // תוספות לטבלאות החיוב לפי חברה (מפרט 7.12)
  q.wk = wk; q.sub = sub; q.ks = ks;
  const ext = S('ext') || S('fext');
  q.cabVilla = q.cabOut && ['עמוד', 'פילר', 'פעמון'].includes(ext) ? 1 : 0;   // ארונית חיצונית לחיבור וילה על עמוד/פילר/פעמון
  q.cabBld = q.cabOut && !q.cabVilla ? 1 : 0;                                   // ארונית חיצונית בבניין: חזית / עורף / אחר
  q.ppc = (wk === 'הקמות' || wk === 'לקוח עסקי') && ks === 'ארונית' && cl === 'פנימי' && S('it') === 'PPC' ? 1 : 0;   // הום פס בניין PPC
  q.feedCl = wk === 'ציר הזנה' && ct !== 'פתיחה סגירה' ? 1 : 0;                // קלוז׳ר בציר הזנה
  q.fault = wk === 'תחזוקה' && sub === 'תקלות' ? 1 : 0;                         // הקפצה לתקלה
  q.rel = q.act ? 1 : 0;                                                         // שחרור – כל דיווח הפעלה = 1
  q.cabFus = ks === 'ארונית' || wk === WK_ACT ? (Number(S('fus')) || 0) : 0;    // היתוכים בארונית (UNIGAEA: עד 4 / עד 8)
  q.tk = S('tk');
  q.cab = S('cab');
  q.cabOpen = cabOpen ? 1 : 0;                                                   // פתיחת ארונית (אין לה עדיין סעיף חיוב)
  q.cabWhy = S('cabWhy');                                                        // סיבה לפתיחת ארונית
  q.notesParts = [S('notes'), S('ctFor') ? 'פתיחה סגירה עבור: ' + S('ctFor') : '', S('it') === 'PPC' && S('units') ? 'יח״ד: ' + S('units') : ''];
  return q;
}

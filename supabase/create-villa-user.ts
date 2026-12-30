// Supabase Edge Function: create-villa-user  (30.12)
// פתיחת משתמש למחלקת וילות – ע״י מנהל מערכת או מנהל וילות ראשי, אחרי אימות דו-שלבי.
// המשתמש נוצר מאומת (בלי מייל), ורק בתפקיד וילות: צוות (אפליקציה) או מנהל (אתר). אי אפשר ליצור מכאן שום תפקיד אחר.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (o: unknown, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { ...cors, "Content-Type": "application/json" } });

function serverKey(): string {
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (legacy) return legacy;
  try {
    const sk = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}");
    return sk.default || (Object.values(sk)[0] as string) || "";
  } catch (_) { return ""; }
}
const claims = (t: string) => {
  try { return JSON.parse(atob(t.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))); } catch (_) { return {}; }
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const key = serverKey();
    if (!key) return json({ error: "חסר מפתח שרת בפונקציה" }, 500);
    const admin = createClient(url, key, { auth: { persistSession: false } });

    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: who, error: werr } = await admin.auth.getUser(token);   // הטוקן נבדק מול השרת, ורק אז קוראים ממנו את רמת האימות
    if (werr || !who?.user) return json({ error: "יש להתחבר מחדש" }, 401);
    if (claims(token).aal !== "aal2") return json({ error: "נדרש אימות דו-שלבי" }, 403);
    const { data: me } = await admin.from("profiles").select("role, villa_off").eq("id", who.user.id).maybeSingle();
    if (!me || !(me.role === "admin" || (me.role === "villa_admin" && !me.villa_off))) return json({ error: "אין הרשאה לפתוח משתמשים" }, 403);

    const b = await req.json().catch(() => ({}));
    const email = String(b.email || "").trim().toLowerCase();
    const password = String(b.password || "");
    const name = String(b.name || "").trim().slice(0, 80);
    const role = b.role === "villa_mgr" ? "villa_mgr" : "villa";
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: "אימייל לא תקין" }, 400);
    if (password.length < 8) return json({ error: "הסיסמה צריכה להיות לפחות 8 תווים" }, 400);
    if (!name) return json({ error: "חובה למלא שם" }, 400);

    const { data: cu, error: cerr } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (cerr || !cu?.user) {
      const m = cerr?.message || "";
      return json({ error: /already|exists|registered/i.test(m) ? "האימייל הזה כבר רשום במערכת. צריך אימייל אחר, או לפנות למנהל המערכת." : "היצירה נכשלה: " + m }, 400);
    }
    const id = cu.user.id, prof = { role, full_name: name, contractor_name: null, villa_off: false };
    let done = false, last = "";
    for (let k = 0; k < 5 && !done; k++) {   // שורת הפרופיל נוצרת בדרך כלל לבד – מחכים לה רגע
      const { data: up, error: ue } = await admin.from("profiles").update(prof).eq("id", id).select("id, role");
      if (up && up.length && up[0].role === role) done = true;
      else { last = ue?.message || last; await new Promise((r) => setTimeout(r, 400)); }
    }
    if (!done) {
      const { error: ie } = await admin.from("profiles").insert({ id, email, ...prof });
      if (ie) { await admin.auth.admin.deleteUser(id); return json({ error: "המשתמש לא נפתח: " + (last || ie.message) }, 500); }
    }
    return json({ ok: true, id });
  } catch (e) {
    return json({ error: String((e as Error)?.message || e) }, 500);
  }
});

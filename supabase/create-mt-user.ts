// Supabase Edge Function: create-mt-user  (14.12)
// יצירת טכנאי למחלקת תחזוקת HOT – ע״י מנהל מערכת או מנהל תחזוקה (תפקיד "מנהל" + מחלקה "תחזוקת HOT בלבד").
// הטכנאי נוצר מאומת (בלי מייל), בתפקיד "קבלן", ומסומן לפיילוט תחזוקת HOT. מנהל תחזוקה לא יכול ליצור מנהלים.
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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const key = serverKey();
    if (!key) return json({ error: "חסר מפתח שרת בפונקציה" }, 500);
    const admin = createClient(url, key, { auth: { persistSession: false } });

    // מי קורא?
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: who, error: werr } = await admin.auth.getUser(token);
    if (werr || !who?.user) return json({ error: "יש להתחבר מחדש" }, 401);
    const { data: me } = await admin.from("profiles").select("role, dept").eq("id", who.user.id).maybeSingle();
    const ok = me && (me.role === "admin" || (me.role === "manager" && me.dept === "hotmt"));
    if (!ok) return json({ error: "אין הרשאה ליצור משתמשים" }, 403);

    const b = await req.json().catch(() => ({}));
    const email = String(b.email || "").trim().toLowerCase();
    const password = String(b.password || "");
    const contractor = String(b.contractor_name || "").trim();
    const fullName = String(b.full_name || "").trim();
    const lang = b.lang === "ru" ? "ru" : "he";
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: "אימייל לא תקין" }, 400);
    if (password.length < 8) return json({ error: "הסיסמה צריכה להיות לפחות 8 תווים" }, 400);
    if (!contractor) return json({ error: "יש למלא שם קבלן (כפי שיופיע בדיווחים)" }, 400);

    const { data: cu, error: cerr } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (cerr || !cu?.user) {
      const m = cerr?.message || "";
      return json({ error: /already|exists|registered/i.test(m) ? "האימייל הזה כבר רשום במערכת. פנה למנהל המערכת כדי לצרף אותו לתחזוקה." : "היצירה נכשלה: " + m }, 400);
    }
    const id = cu.user.id;
    const prof = { role: "contractor", contractor_name: contractor, full_name: fullName || null, lang, hot_mt: true };
    // שורת הפרופיל נוצרת בדרך כלל אוטומטית – מחכים לה רגע, ואם אין – יוצרים
    let done = false;
    for (let k = 0; k < 5 && !done; k++) {
      const { data: up } = await admin.from("profiles").update(prof).eq("id", id).select("id");
      if (up && up.length) done = true; else await new Promise((r) => setTimeout(r, 400));
    }
    if (!done) {
      const { error: ierr } = await admin.from("profiles").insert({ id, email, ...prof });
      if (ierr) return json({ error: "המשתמש נוצר אבל הפרופיל לא נשמר: " + ierr.message, id }, 500);
    }
    return json({ ok: true, id });
  } catch (e) {
    return json({ error: String((e as Error)?.message || e) }, 500);
  }
});

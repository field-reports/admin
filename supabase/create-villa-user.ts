// Supabase Edge Function: create-villa-user  (30.12, גרסה 2)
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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const key = serverKey();
    if (!key) return json({ error: "חסר מפתח שרת בפונקציה" }, 500);
    const admin = createClient(url, key, { auth: { persistSession: false } });

    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: who, error: werr } = await admin.auth.getUser(token);
    if (werr || !who?.user) return json({ error: "יש להתחבר מחדש" }, 401);
    // ההרשאה נבדקת בשם המשתמש עצמו, באותה פונקציה שהאתר משתמש בה (מנהל ראשי / מנהל מערכת, אחרי אימות דו-שלבי)
    const pub = req.headers.get("apikey") || Deno.env.get("SUPABASE_ANON_KEY") || key;
    const asUser = async (fn: string, args: unknown) => {
      const r = await fetch(url + "/rest/v1/rpc/" + fn, { method: "POST", headers: { apikey: pub, Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: JSON.stringify(args) });
      const j = await r.json().catch(() => null);
      return { ok: r.ok, data: j, msg: (j && j.message) || ("שגיאה " + r.status) };
    };
    const can = await asUser("villa_lead", {});
    if (!can.ok) return json({ error: "בדיקת ההרשאה נכשלה: " + can.msg }, 500);
    if (can.data !== true) return json({ error: "רק מנהל וילות ראשי או מנהל מערכת יכולים לפתוח משתמשים" }, 403);

    const b = await req.json().catch(() => ({}));
    const email = String(b.email || "").trim().toLowerCase();
    const password = String(b.password || "");
    const name = String(b.name || "").trim().slice(0, 80);
    const role = b.role === "villa_mgr" ? "villa_mgr" : "villa";
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: "אימייל לא תקין" }, 400);
    if (password.length < 8) return json({ error: "הסיסמה צריכה להיות לפחות 8 תווים" }, 400);
    if (!name) return json({ error: "חובה למלא שם" }, 400);

    const { data: cu, error: cerr } = await admin.auth.admin.createUser({ email, password, email_confirm: true, app_metadata: { villa_by: who.user.id } });
    if (cerr || !cu?.user) {
      const m = cerr?.message || "";
      return json({ error: /already|exists|registered/i.test(m) ? "האימייל הזה כבר רשום במערכת. צריך אימייל אחר, או לפנות למנהל המערכת." : "היצירה נכשלה: " + m }, 400);
    }
    const id = cu.user.id;
    const set = await asUser("villa_user_adopt", { target: id, p_role: role, p_name: name });
    if (!set.ok || set.data !== true) {   // בלי תפקיד אין משתמש: מוחקים את החשבון כדי שאפשר יהיה לנסות שוב עם אותו אימייל
      await admin.auth.admin.deleteUser(id);
      return json({ error: "המשתמש לא נפתח: " + set.msg }, 500);
    }
    return json({ ok: true, id });
  } catch (e) {
    return json({ error: String((e as Error)?.message || e) }, 500);
  }
});

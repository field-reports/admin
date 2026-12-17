// Supabase Edge Function: send-push
// שולחת התראת Push לטלפונים הרשומים של הקהל שנבחר בהודעה. מנהל מערכת בלבד.
// עובדת עם ההרשאות של המנהל שקרא לה (בלי מפתח שרת), כך שאין תלות בסוג המפתחות של הפרויקט.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
// 15.12: התראות למנהלים נפתחות תמיד באתר הניהול – גם כשהן מגיעות לטלפון דרך אפליקציית הטכנאים
const ADMIN_URL = "https://field-reports.github.io/admin/";
const toAdmin = (l?: string) => { try { return new URL(l || "./", ADMIN_URL).href; } catch (_) { return ADMIN_URL; } };
const json = (o: unknown, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    let apikey = req.headers.get("apikey") || Deno.env.get("SUPABASE_ANON_KEY") || "";
    if (!apikey) {
      try {
        const pk = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") || "{}");
        apikey = pk.default || (Object.values(pk)[0] as string) || "";
      } catch (_) { /* ignore */ }
    }
    const body = await req.json().catch(() => ({}));

    // התראה למנהלים על אירוע (בקשת איפוס סיסמה / דיווח חדש) – טקסט קבוע, ורק אם האירוע באמת קרה (נבדק ב-SQL)
    if (body.event === "password_request" || body.event === "new_report") {
      const pub = createClient(url, apikey);
      const { data: tg, error: terr } = await pub.rpc("push_admin_targets", { kind: body.event });
      if (terr) return json({ error: "targets failed", detail: terr.message }, 500);
      webpush.setVapidDetails(
        (Deno.env.get("VAPID_SUBJECT") || "mailto:admin@example.com").trim(),
        Deno.env.get("VAPID_PUBLIC_KEY")!.trim(),
        Deno.env.get("VAPID_PRIVATE_KEY")!.trim(),
      );
      const msg = body.event === "password_request"
        ? { title: "🔑 בקשת איפוס סיסמה", body: "טכנאי ביקש איפוס סיסמה – פתח את לוח הניהול" }
        : { title: "📋 דיווח חדש ממתין לאישור", body: "נכנס דיווח חדש – פתח את לוח הניהול" };
      let ok = 0;
      await Promise.all((tg || []).map(async (s: any) => {
        try { await webpush.sendNotification({ endpoint: s.t_endpoint, keys: { p256dh: s.t_p256dh, auth: s.t_auth } }, JSON.stringify({ ...msg, url: toAdmin("./") }), { TTL: 3600 }); ok++; } catch (_) { /* ignore */ }
      }));
      return json({ sent: ok, total: (tg || []).length });
    }

    // סיכום בוקר / סיכום ערב (נקראים מהמשימות המתוזמנות ב-Supabase) – הטקסט והיעדים נקבעים ב-SQL.
    // המשימה המתוזמנת שולחת קוד סודי (token) שנשמר רק בתוך מסד הנתונים, כך שאי אפשר להפעיל את הסיכום מבחוץ.
    // + האקסל החודשי (1 לחודש): התראה עם קישור שפותח את אתר הניהול ומוריד את האקסל של החודש שעבר
    if (body.event === "morning_summary" || body.event === "evening_summary" || body.event === "monthly_excel") {
      const pub = createClient(url, apikey);
      const fn = body.event === "morning_summary" ? "morning_summary_targets" : body.event === "evening_summary" ? "evening_summary_targets" : "monthly_excel_targets";
      let { data: tg, error: terr } = await pub.rpc(fn, { p_token: String(body.token || "") });
      // מעבר: אם קובץ ה-SQL החדש עוד לא הורץ, סיכום הבוקר ממשיך לעבוד כמו קודם
      if (terr && fn === "morning_summary_targets") ({ data: tg, error: terr } = await pub.rpc(fn));
      if (terr) return json({ error: "summary failed", detail: terr.message }, 500);
      if (!tg || !tg.length) return json({ sent: 0, total: 0, note: "nothing to send" });
      webpush.setVapidDetails(
        (Deno.env.get("VAPID_SUBJECT") || "mailto:admin@example.com").trim(),
        Deno.env.get("VAPID_PUBLIC_KEY")!.trim(),
        Deno.env.get("VAPID_PRIVATE_KEY")!.trim(),
      );
      let ok = 0;
      await Promise.all(tg.map(async (s: any) => {
        try { await webpush.sendNotification({ endpoint: s.t_endpoint, keys: { p256dh: s.t_p256dh, auth: s.t_auth } }, JSON.stringify({ title: s.title, body: s.body, url: toAdmin(s.link || "./") }), { TTL: body.event === "monthly_excel" ? 86400 : 14400 }); ok++; } catch (_) { /* ignore */ }
      }));
      return json({ sent: ok, total: tg.length });
    }

    const db = createClient(url, apikey, { global: { headers: { Authorization: "Bearer " + token } } });

    const { data: u, error: uerr } = await db.auth.getUser(token);
    if (!u?.user) return json({ error: "unauthorized", detail: uerr?.message }, 401);

    const { data: me, error: merr } = await db.from("profiles").select("role").eq("id", u.user.id).maybeSingle();
    if (me?.role !== "admin") return json({ error: "forbidden", role: me?.role || null, detail: merr?.message || null }, 403);

    const { data: ann, error: aerr } = await db.from("announcements").select("*").eq("id", body.announcement_id).maybeSingle();
    if (!ann) return json({ error: "announcement not found", detail: aerr?.message || null }, 400);

    webpush.setVapidDetails(
      (Deno.env.get("VAPID_SUBJECT") || "mailto:admin@example.com").trim(),
      Deno.env.get("VAPID_PUBLIC_KEY")!.trim(),
      Deno.env.get("VAPID_PRIVATE_KEY")!.trim(),
    );

    const { data: profs, error: perr } = await db.from("profiles").select("id,role");
    const roleOf = new Map((profs || []).map((p: any) => [p.id, p.role]));
    const wanted = (uid: string) => {
      const r = roleOf.get(uid);
      if (ann.audience === "user") return uid === ann.target_user;   // 17.12 הודעה אישית – רק לטכנאי/משתמש שנבחר
      return ann.audience === "all" || (ann.audience === "contractor" && r === "contractor") ||
        (ann.audience === "staff" && (r === "admin" || r === "manager"));
    };
    const { data: subs, error: serr } = await db.from("push_subscriptions").select("endpoint,p256dh,auth,user_id");
    if (serr || perr) return json({ error: "read failed", detail: (serr || perr)?.message }, 500);
    const targets = (subs || []).filter((s: any) => wanted(s.user_id));

    const payload = JSON.stringify({
      title: ann.title || "הודעה מהמנהל",
      body: String(ann.body || "").slice(0, 180),
      url: "./",
    });
    let sent = 0, failed = 0;
    const errs: string[] = [];
    await Promise.all(targets.map(async (s: any) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 86400 });
        sent++;
      } catch (e: any) {
        failed++;
        errs.push(String(e?.statusCode || e?.message || e).slice(0, 80));
        if (e?.statusCode === 404 || e?.statusCode === 410) await db.from("push_subscriptions").delete().eq("endpoint", s.endpoint);
      }
    }));
    return json({ sent, failed, total: targets.length, errors: errs.slice(0, 3) });
  } catch (e) {
    return json({ error: String((e as Error)?.message || e) }, 500);
  }
});

/**
 * Edge Function: send-reminders (v2)
 * The app-closed brain — every 15 minutes it does five jobs:
 *  1. Scheduled reminders (checks at custom times, insulin, weekly Ozempic,
 *     appointments) — computed per user in THEIR timezone, gated by the same
 *     policy the device enforces (toggles, snoozes, quiet hours).
 *  2. Missed-medication detection — a slot 2+ hours past with no insulin
 *     dose synced for it → a gentle nudge. Works with the app fully closed.
 *  3. Low-glucose detection from freshly synced readings → alert the owner's
 *     other devices AND fan out to family granted emergency_alerts.
 *  4. Escalation — a critical alert still unopened after 10 minutes is
 *     re-sent once, firmly. Criticals don't get to be ignored quietly.
 *  5. Blood-test reminders — lab HbA1c older than 100 days → weekly nudge.
 *
 * Transports: 'webpush' rows go via Web Push/VAPID (Apple relays to APNs for
 * installed PWAs; Chrome relays via FCM's web endpoint). 'fcm' rows — future
 * native apps — go via FCM HTTP v1 with a service-account OAuth token.
 *
 * Secrets: SB_URL, SB_SERVICE_ROLE_KEY, VAPID_*, and optionally
 * FCM_SERVICE_ACCOUNT (the JSON key file contents) to enable the FCM branch.
 */
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3";

const supabase = createClient(Deno.env.get("SB_URL")!, Deno.env.get("SB_SERVICE_ROLE_KEY")!);
webpush.setVapidDetails(
  Deno.env.get("VAPID_SUBJECT") ?? "mailto:admin@example.com",
  Deno.env.get("VAPID_PUBLIC_KEY")!, Deno.env.get("VAPID_PRIVATE_KEY")!
);

/* ── FCM HTTP v1 (optional transport for native apps) ─────────────────── */
let fcmToken: { value: string; exp: number } | null = null;

/** Mint (and cache) an OAuth token from the service-account key via RS256 JWT. */
async function getFcmAccessToken(): Promise<string | null> {
  const raw = Deno.env.get("FCM_SERVICE_ACCOUNT");
  if (!raw) return null;
  if (fcmToken && fcmToken.exp > Date.now() + 60_000) return fcmToken.value;
  const sa = JSON.parse(raw);
  const now = Math.floor(Date.now() / 1000);
  const enc = (o: unknown) => btoa(JSON.stringify(o)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const unsigned = `${enc({ alg: "RS256", typ: "JWT" })}.${enc({
    iss: sa.client_email, scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600
  })}`;
  const pem = sa.private_key.replace(/-----[^-]+-----/g, "").replace(/\s/g, "");
  const key = await crypto.subtle.importKey("pkcs8",
    Uint8Array.from(atob(pem), c => c.charCodeAt(0)),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned)));
  const jwt = `${unsigned}.${btoa(String.fromCharCode(...sig)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")}`;
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${jwt}`
  });
  const json = await res.json();
  if (!json.access_token) return null;
  fcmToken = { value: json.access_token, exp: Date.now() + (json.expires_in ?? 3600) * 1000 };
  return fcmToken.value;
}

/** Send one payload to one FCM device token. */
async function sendFcm(token: string, payload: Record<string, string>): Promise<number> {
  const access = await getFcmAccessToken();
  if (!access) return 0;
  const sa = JSON.parse(Deno.env.get("FCM_SERVICE_ACCOUNT")!);
  const res = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
    method: "POST",
    headers: { Authorization: `Bearer ${access}`, "Content-Type": "application/json" },
    body: JSON.stringify({ message: {
      token,
      notification: { title: payload.title, body: payload.body },
      data: { link: payload.link ?? "/", rule: payload.rule ?? "", tag: payload.tag ?? "" },
      android: { priority: payload.rule === "low_glucose" ? "HIGH" : "NORMAL" }
    }})
  });
  return res.status;
}

/* ── Unified delivery: every device a user has, whatever its transport ── */
async function pushToUser(userId: string, payload: { title: string; body: string; link: string; rule?: string; tag?: string }): Promise<void> {
  const { data: subs } = await supabase.from("push_subscriptions").select("*").eq("user_id", userId);
  for (const s of subs ?? []) {
    try {
      if (s.transport === "fcm" && s.fcm_token) {
        const status = await sendFcm(s.fcm_token, payload as Record<string, string>);
        if (status === 404 || status === 410) { await supabase.from("push_subscriptions").delete().eq("id", s.id); continue; }
      } else {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify(payload)
        );
      }
      await supabase.from("push_subscriptions").update({ last_success_at: new Date().toISOString(), failed_count: 0 }).eq("id", s.id);
    } catch (err: any) {
      const gone = err?.statusCode === 404 || err?.statusCode === 410;
      if (gone || s.failed_count >= 5) await supabase.from("push_subscriptions").delete().eq("id", s.id);
      else await supabase.from("push_subscriptions").update({ failed_count: s.failed_count + 1 }).eq("id", s.id);
    }
  }
}

/* ── Policy mirror of lib/notify/policy.ts ───────────────────────────── */
function shouldDeliver(prefs: any, rule: string, tz: string, now: Date): boolean {
  if (!prefs || Object.keys(prefs).length === 0) return true;
  if (prefs.enabled === false) return rule === "low_glucose" && prefs.rules?.low_glucose?.on !== false;
  if (prefs.rules?.[rule]?.on === false) return false;
  if (rule === "low_glucose") return true;                       // criticals ignore snooze/quiet
  const snoozed = prefs.snoozedUntil?.[rule];
  if (snoozed && new Date(snoozed) > now) return false;
  if (prefs.quiet?.on) {
    const fmt = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: false });
    const [h, m] = fmt.format(now).split(":").map(Number);
    const n = h * 60 + m;
    const toMin = (s: string) => { const [a, b] = s.split(":").map(Number); return a * 60 + b; };
    const start = toMin(prefs.quiet.start ?? "22:30"), end = toMin(prefs.quiet.end ?? "07:00");
    if (start <= end ? n >= start && n < end : n >= start || n < end) return false;
  }
  return true;
}

/** Local wall-clock helpers in the user's timezone. */
function localParts(tz: string, d: Date) {
  const s = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", weekday: "short", hour12: false }).formatToParts(d);
  const get = (t: string) => s.find(p => p.type === t)?.value ?? "";
  return { minutes: Number(get("hour")) * 60 + Number(get("minute")),
           day: ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].indexOf(get("weekday")) };
}
const toMin = (hhmm: string) => { const [a, b] = hhmm.split(":").map(Number); return a * 60 + b; };
const inWindow = (target: string, nowMin: number) => { const t = toMin(target); return t >= nowMin && t < nowMin + 15; };

/** Record once per hour per (user, kind, title); returns the row id or null. */
async function recordOnce(userId: string, kind: string, title: string, body: string, link: string): Promise<string | null> {
  const hourAgo = new Date(Date.now() - 3_600_000).toISOString();
  const { data: dup } = await supabase.from("notification_history")
    .select("id").eq("user_id", userId).eq("kind", kind).eq("title", title)
    .gte("created_at", hourAgo).limit(1);
  if (dup && dup.length > 0) return null;
  const { data } = await supabase.from("notification_history").insert({
    user_id: userId, kind, title, body, deep_link: link, status: "sent", scheduled_for: new Date().toISOString()
  }).select("id").single();
  return data?.id ?? null;
}

/** recordOnce + push with the history id as the tracking tag. */
async function notify(userId: string, rule: string, kind: string, title: string, body: string, link: string): Promise<boolean> {
  const id = await recordOnce(userId, kind, title, body, link);
  if (!id) return false;
  await pushToUser(userId, { title, body, link, rule, tag: id });
  return true;
}

const SLOTS = [
  ["morning", "morning_at", "Morning check", "/check/morning"],
  ["lunch", "lunch_at", "Lunch check", "/check/lunch"],
  ["dinner", "dinner_at", "Dinner check", "/check/dinner"],
  ["bedtime", "bedtime_at", "Bedtime check", "/check/bedtime"]
] as const;

Deno.serve(async (req) => {
  const auth = req.headers.get("Authorization") ?? "";
  if (!auth.includes(Deno.env.get("SB_SERVICE_ROLE_KEY")!)) {
    return new Response(JSON.stringify({ error: "forbidden" }), { status: 403 });
  }
  const now = new Date();
  let sent = 0;

  const { data: settings, error } = await supabase.from("reminder_settings").select("*");
  if (error) return new Response(JSON.stringify({ error: error.message }), { status: 500 });

  for (const rs of settings ?? []) {
    const prefs = rs.prefs ?? {};
    const { minutes, day } = localParts(rs.timezone, now);
    const times = prefs.checkTimes ?? {};

    // 1a. Check-in reminders at the user's own times (prefs beat columns).
    for (const [slot, col, title, link] of SLOTS) {
      const t = (times[slot] as string | undefined) ?? (rs[col] as string | null)?.slice(0, 5);
      if (!t || !inWindow(t, minutes)) continue;
      if (!shouldDeliver(prefs, "glucose_checks", rs.timezone, now)) continue;
      if (await notify(rs.user_id, "glucose_checks", "check_in", title, "Your usual time — takes 20 seconds.", link)) sent++;
    }

    // 1b. Insulin + weekly Ozempic at policy times.
    const rules = prefs.rules ?? {};
    for (const [key, title] of [["insulin_morning", "Morning insulin"], ["insulin_evening", "Evening insulin"]] as const) {
      const t = rules[key]?.time;
      if (t && inWindow(t, minutes) && shouldDeliver(prefs, key, rs.timezone, now)) {
        if (await notify(rs.user_id, key, "medication", title, "Log it as you go.", "/injections")) sent++;
      }
    }
    const oz = rules.ozempic_weekly;
    if (oz?.time && inWindow(oz.time, minutes) && day === (oz.day ?? 3)
        && shouldDeliver(prefs, "ozempic_weekly", rs.timezone, now)) {
      if (await notify(rs.user_id, "ozempic_weekly", "medication", "Ozempic day", "Weekly dose today — takes a minute.", "/injections")) sent++;
    }

    // 2. Missed medication — a check slot 2h+ past with no insulin synced today.
    if (shouldDeliver(prefs, "missed_meds", rs.timezone, now)) {
      for (const [slot] of SLOTS) {
        if (slot === "bedtime") continue;                        // basal handled at bedtime+
        const t = (times[slot] as string | undefined) ?? "12:30";
        if (minutes < toMin(t) + 120 || minutes > toMin(t) + 135) continue;  // one 15-min window
        const dayStartLocal = new Date(now.getTime() - minutes * 60000);
        const { data: dose } = await supabase.from("insulin_doses")
          .select("id").eq("user_id", rs.user_id)
          .gte("taken_at", dayStartLocal.toISOString()).is("deleted_at", null).limit(1);
        // Any dose today counts as "engaged" — the goal is a nudge, not surveillance.
        if (!dose || dose.length === 0) {
          if (await notify(rs.user_id, "missed_meds", "medication",
            `${slot[0].toUpperCase()}${slot.slice(1)} dose not logged`,
            "If you took it, a quick log keeps the record honest. If not — it may not be too late.",
            "/injections")) sent++;
          break;                                                 // one nudge per run, max
        }
      }
    }

    // 5. Blood test reminder — last lab HbA1c older than 100 days, Mondays.
    if (day === 1 && minutes >= 540 && minutes < 555 && shouldDeliver(prefs, "blood_tests", rs.timezone, now)) {
      const { data: lab } = await supabase.from("blood_tests")
        .select("id").eq("user_id", rs.user_id)
        .gte("created_at", new Date(Date.now() - 100 * 86400000).toISOString()).limit(1);
      if (!lab || lab.length === 0) {
        if (await notify(rs.user_id, "blood_tests", "lab_due", "HbA1c due",
          "A lab result anchors the app's estimates — book when convenient.", "/reports/hba1c")) sent++;
      }
    }
  }

  // 1c. Appointment reminders (unchanged logic, tracked tags).
  const { data: appts } = await supabase.from("appointments")
    .select("id, user_id, scheduled_at, purpose").eq("status", "scheduled")
    .is("deleted_at", null).gte("scheduled_at", now.toISOString());
  for (const a of appts ?? []) {
    const rs = (settings ?? []).find(r => r.user_id === a.user_id);
    const hours = rs?.prefs?.rules?.appointments?.hoursBefore ?? rs?.appt_hours_before ?? 24;
    const delta = new Date(a.scheduled_at).getTime() - now.getTime();
    if (delta > hours * 3_600_000 || delta < hours * 3_600_000 - 15 * 60_000) continue;
    if (rs && !shouldDeliver(rs.prefs, "appointments", rs.timezone, now)) continue;
    if (await notify(a.user_id, "appointments", "appointment", "Appointment coming up",
      `${a.purpose ?? "Appointment"} — a Doctor Summary takes two taps.`, "/reports/gp")) sent++;
  }

  // 3. Low glucose from freshly synced readings → owner devices + family.
  const { data: lows } = await supabase
    .from("glucose_readings")
    .select("id, user_id, value_mmol, taken_at, patient:patients!inner(display_name, hypo_alert_mmol)")
    .gte("taken_at", new Date(now.getTime() - 20 * 60_000).toISOString())
    .is("deleted_at", null);
  for (const r of lows ?? []) {
    const p: any = r.patient;
    if (Number(r.value_mmol) >= Number(p.hypo_alert_mmol)) continue;
    // Owner's other devices (the logging device already showed it locally).
    if (await notify(r.user_id, "low_glucose", "hypo_alert",
      `Low reading — ${Number(r.value_mmol).toFixed(1)} mmol/L`,
      "Treat it as planned with your care team, then re-check.", "/check/spot")) sent++;
    // Family granted emergency alerts.
    const { data: circle } = await supabase.from("care_circle_members")
      .select("member_id, is_admin, emergency_alerts")
      .eq("owner_id", r.user_id).eq("status", "active");
    for (const m of circle ?? []) {
      if (!m.member_id || !(m.emergency_alerts || m.is_admin)) continue;
      if (await notify(m.member_id, "low_glucose", "family_emergency",
        `${p.display_name} logged a low glucose`,
        "A call or message from you might mean a lot right now.", "/family")) sent++;
    }
  }

  // 4. Escalation — criticals unopened after 10 minutes get ONE firm re-send.
  const { data: stale } = await supabase.from("notification_history")
    .select("id, user_id, kind, title, body, deep_link, escalation_count, created_at")
    .in("kind", ["hypo_alert", "family_emergency"])
    .eq("status", "sent").is("opened_at", null).eq("escalation_count", 0)
    .lte("created_at", new Date(now.getTime() - 10 * 60_000).toISOString())
    .gte("created_at", new Date(now.getTime() - 60 * 60_000).toISOString());
  for (const n of stale ?? []) {
    await supabase.from("notification_history").update({ escalation_count: 1 }).eq("id", n.id);
    await pushToUser(n.user_id, {
      title: `Still there? ${n.title}`, body: n.body ?? "", link: n.deep_link ?? "/",
      rule: "low_glucose", tag: n.id
    });
    sent++;
  }

  return new Response(JSON.stringify({ ok: true, sent }), { headers: { "Content-Type": "application/json" } });
});

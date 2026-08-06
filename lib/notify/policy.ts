/**
 * Notification policy — the pure decision layer.
 * "Should this reminder fire, right now, for this user?" answered from
 * preferences alone: rule toggle → snooze → quiet hours (emergencies exempt).
 * Pure functions, fully unit-testable, shared by the client scheduler and
 * (in JSON form) by the server's send-reminders function.
 */
import type { NotifPrefs } from "@/lib/store";

export type RuleKey = keyof NotifPrefs["rules"];

/** Minutes since midnight for an "HH:MM" string. */
export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

/**
 * Is `now` inside the quiet window? Handles windows that wrap midnight
 * (22:30 → 07:00 means "late evening OR early morning").
 */
export function inQuietHours(prefs: NotifPrefs, now: Date): boolean {
  if (!prefs.quiet.on) return false;
  const n = now.getHours() * 60 + now.getMinutes();
  const start = toMinutes(prefs.quiet.start), end = toMinutes(prefs.quiet.end);
  return start <= end ? n >= start && n < end : n >= start || n < end;
}

/** Is this rule currently snoozed? */
export function isSnoozed(prefs: NotifPrefs, rule: RuleKey, now: Date): boolean {
  const until = prefs.snoozedUntil[rule];
  return Boolean(until && new Date(until) > now);
}

/**
 * The one gate every notification passes through.
 * low_glucose is the emergency rule: it respects its own on/off switch and
 * nothing else — no quiet hours, no snooze. A hypo does not keep office hours.
 */
export function shouldDeliver(prefs: NotifPrefs, rule: RuleKey, now: Date): boolean {
  if (!prefs.enabled) return rule === "low_glucose" && prefs.rules.low_glucose.on;
  if (!prefs.rules[rule]?.on) return false;
  if (rule === "low_glucose") return true;
  if (isSnoozed(prefs, rule, now)) return false;
  if (inQuietHours(prefs, now)) return false;
  return true;
}

/** True when `now` is within the 1-minute window of an "HH:MM" target. */
export function atTime(hhmm: string | undefined, now: Date): boolean {
  if (!hhmm) return false;
  return now.getHours() * 60 + now.getMinutes() === toMinutes(hhmm);
}

/** Human copy per rule — one voice across banner, centre, and push. */
export const RULE_COPY: Record<RuleKey, { title: string; body: string; href: string }> = {
  insulin_morning: { title: "Morning insulin", body: "NovoRapid with breakfast — log it as you go.", href: "/injections" },
  insulin_evening: { title: "Evening insulin", body: "Dinner dose — the map suggests a rested site.", href: "/injections" },
  ozempic_weekly:  { title: "Ozempic day", body: "Weekly dose today — takes a minute.", href: "/injections" },
  meds:            { title: "Medication time", body: "Tablets due this slot.", href: "/meds" },
  glucose_checks:  { title: "Glucose check", body: "Your usual check-in — 20 seconds.", href: "/check/spot" },
  appointments:    { title: "Appointment coming up", body: "A Doctor Summary takes two taps.", href: "/reports/gp" },
  blood_tests:     { title: "Blood test due", body: "A lab HbA1c anchors the app's estimates.", href: "/reports/hba1c" },
  refills:         { title: "Prescription running low", body: "Renewal worth arranging this week.", href: "/meds/inventory" },
  missed_meds:     { title: "Dose not logged", body: "If you took it, log it — if not, it may not be too late.", href: "/meds" },
  repeated_highs:  { title: "Pattern of highs", body: "Same time of day, several days — worth a look.", href: "/graphs" },
  low_glucose:     { title: "Low glucose", body: "Treat as planned with your care team, then re-check.", href: "/check/spot" }
};

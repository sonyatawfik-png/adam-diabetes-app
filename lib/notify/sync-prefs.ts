"use client";
/**
 * Preference sync — mirrors the local notification policy to
 * reminder_settings so the server's push scheduler follows the same rules
 * (quiet hours, toggles, snoozes) even when the app is closed. Best-effort:
 * unconfigured or offline deployments simply stay local.
 */
import { getSupabase } from "@/lib/supabase/client";
import { useDB } from "@/lib/store";

/** Debounced upsert of current prefs. Safe to call after every change. */
let timer: ReturnType<typeof setTimeout> | null = null;
export function syncPrefsToServer(): Promise<void> {
  return new Promise((resolve) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(async () => {
      try {
        const supabase = getSupabase();
        if (!supabase) return resolve();
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return resolve();
        // Read prefs straight from storage — this module has no React scope.
        const raw = localStorage.getItem("glucotrack-db-v1");
        if (!raw) return resolve();
        const prefs = JSON.parse(raw).settings?.notifPrefs;
        if (!prefs) return resolve();
        await supabase.from("reminder_settings").upsert({
          user_id: user.id,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          morning_at: prefs.rules.glucose_checks.on ? (prefs.checkTimes?.morning ?? "07:30") : null,
          lunch_at: prefs.rules.glucose_checks.on ? (prefs.checkTimes?.lunch ?? "12:30") : null,
          dinner_at: prefs.rules.glucose_checks.on ? (prefs.checkTimes?.dinner ?? "18:30") : null,
          bedtime_at: prefs.rules.glucose_checks.on ? (prefs.checkTimes?.bedtime ?? "22:00") : null,
          appt_hours_before: prefs.rules.appointments.hoursBefore ?? 24,
          prefs   // full policy JSON — the edge function enforces it
        }, { onConflict: "user_id" });
      } catch { /* best-effort */ }
      resolve();
    }, 800);
  });
}
export { useDB };

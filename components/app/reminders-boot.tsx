"use client";
/**
 * RemindersBoot — the client-side scheduler.
 *
 * A one-minute tick evaluates every reminder rule against the policy layer
 * and delivers what's due. This covers the app-open case on all platforms
 * instantly; the send-reminders edge function covers the app-closed case via
 * push. Both write the same deterministic ids into the same centre, so the
 * two paths can never double-notify.
 *
 * Also: listens for snooze messages from the service worker (notification
 * action buttons), and immediately escalates urgent insights (low glucose)
 * from the rules engine to a system notification — quiet hours don't apply.
 */
import { useInsights } from "@/lib/intelligence/use-insights";
import { deliver } from "@/lib/notify/deliver";
import { atTime, shouldDeliver, type RuleKey } from "@/lib/notify/policy";
import { mutate, todayISO, useDB, type Slot } from "@/lib/store";
import { daysOfSupply } from "@/lib/inventory";
import { useEffect, useRef } from "react";

/** Minutes past a target time "HH:MM" (negative = before). */
function minutesPast(hhmm: string, now: Date): number {
  const [h, m] = hhmm.split(":").map(Number);
  return now.getHours() * 60 + now.getMinutes() - (h * 60 + m);
}

export function RemindersBoot() {
  const db = useDB();
  const insights = useInsights();
  const dbRef = useRef(db);
  dbRef.current = db;

  /* ── The minute tick: fixed-time reminders ── */
  useEffect(() => {
    /** One evaluation pass — called every minute and once on mount. */
    function tick() {
      const d = dbRef.current;
      const prefs = d.settings.notifPrefs;
      const now = new Date();
      const today = todayISO();
      const fire = (rule: RuleKey, suffix: string, overrides?: Parameters<typeof deliver>[2]) => {
        if (shouldDeliver(prefs, rule, now)) void deliver(rule, `remind-${rule}-${suffix}-${today}`, overrides);
      };
      /**
       * Fire at the target minute, then — if repeats are on and the slot is
       * still not done — again every `afterMinutes`, up to `max` extra
       * nudges. Each repeat has its own id, so the centre shows the story.
       */
      const fireWithRepeats = (rule: RuleKey, suffix: string, time: string, stillNeeded: () => boolean,
                               overrides?: Parameters<typeof deliver>[2]) => {
        const past = minutesPast(time, now);
        if (past === 0) { fire(rule, suffix, overrides); return; }
        const rp = prefs.repeat;
        if (!rp.on || past <= 0 || !stillNeeded()) return;
        for (let n = 1; n <= rp.max; n++) {
          if (past === n * rp.afterMinutes) fire(rule, `${suffix}-r${n}`, overrides);
        }
      };

      // Custom check-in times — the schedule is the user's own.
      const times = prefs.checkTimes;

      // Morning / evening insulin — user-set times, repeated until a dose lands.
      const dosedToday = () => d.doses.some(x => x.takenAt.slice(0, 10) === today);
      if (prefs.rules.insulin_morning.time)
        fireWithRepeats("insulin_morning", "am", prefs.rules.insulin_morning.time, () => !dosedToday());
      if (prefs.rules.insulin_evening.time)
        fireWithRepeats("insulin_evening", "pm", prefs.rules.insulin_evening.time, () => !dosedToday());

      // Weekly Ozempic — user-set weekday + time.
      const oz = prefs.rules.ozempic_weekly;
      if (now.getDay() === (oz.day ?? 3) && atTime(oz.time, now)) fire("ozempic_weekly", "wk");

      // Tablet slots — at the custom check times, repeated while undone.
      for (const med of d.meds) {
        if (med.isInsulin || !Array.isArray(med.schedule)) continue;
        for (const slot of med.schedule) {
          fireWithRepeats("meds", `${med.id}-${slot}`, times[slot],
            () => !(d.checksDone[today] ?? []).includes(slot),
            { title: `${med.name} — ${slot}`, body: `${med.strength} due now.` });
        }
      }

      // Glucose check-ins — repeated while that slot stays undone.
      for (const slot of Object.keys(times) as Slot[]) {
        fireWithRepeats("glucose_checks", slot, times[slot],
          () => !(d.checksDone[today] ?? []).includes(slot), { href: `/check/${slot}` });
      }
    }
    tick();
    const id = setInterval(tick, 60_000);
    return () => clearInterval(id);
  }, []);

  /* ── Insight escalation: date-based + pattern + emergency rules ── */
  useEffect(() => {
    const prefs = db.settings.notifPrefs;
    const now = new Date();
    const today = todayISO();
    for (const i of insights) {
      // Map insight kinds onto notification rules; skip everything else
      // (AlertsBoot already keeps the centre complete).
      const rule: RuleKey | null =
        i.kind === "low_glucose" ? "low_glucose" :
        i.kind === "repeated_highs" ? "repeated_highs" :
        i.kind === "missed_medication" ? "missed_meds" :
        i.kind === "appointment" ? "appointments" :
        i.kind === "blood_test" ? "blood_tests" : null;
      // Critical repeat: a low that's still unread in the centre re-alerts
      // every 5 minutes, up to 3 extra times. Silence is not acknowledgement.
      if (i.kind === "low_glucose") {
        const base = db.notifs.find(n => n.id === i.id);
        if (base && !base.read) {
          const ageMin = Math.floor((Date.now() - new Date(base.at).getTime()) / 60000);
          for (let n = 1; n <= 3; n++) {
            if (ageMin >= n * 5) void deliver("low_glucose", `${i.id}-cr${n}`, { title: `Still there? ${i.title}`, body: i.body, href: i.href });
          }
        }
      }
      if (rule && shouldDeliver(prefs, rule, now)) {
        // Same id as AlertsBoot's mirror — both paths converge on ONE centre
        // entry; deliver() adds the system banner AlertsBoot doesn't.
        void deliver(rule, i.id, { title: i.title, body: i.body, href: i.href }).then(isNew => {
          // Emergency fan-out to the family circle — fire-and-forget, only on
          // the first delivery of this insight, only for lows. The server
          // checks who was granted emergency_alerts and rate-limits per circle.
          if (isNew && rule === "low_glucose") {
            fetch("/api/family/alert", {
              method: "POST", headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ kind: "low_glucose", value: i.title.split("— ")[1] })
            }).catch(() => {});
          }
        });
      }
    }
    // Prescription renewals — daysBefore threshold from prefs.
    if (shouldDeliver(prefs, "refills", now)) {
      // Computed days-of-supply where inventory exists; legacy field otherwise.
      const soon = db.meds.filter(m => daysOfSupply(m, db) <= (prefs.rules.refills.daysBefore ?? 7));
      if (soon.length) {
        void deliver("refills", `remind-refills-${today}`,
          { body: `${soon.map(m => m.name).join(", ")} — renewal${soon.length > 1 ? "s" : ""} worth arranging.` });
      }
    }
  }, [insights, db]);   // whole-db dep: the scheduler reads doses/checksDone/appts too (audit fix)

  /* ── Snooze messages from the service worker's action button ── */
  useEffect(() => {
    /** SW posts {type:"snooze", rule} when the banner's Snooze is tapped. */
    function onMessage(e: MessageEvent) {
      if (e.data?.type !== "snooze" || !e.data.rule) return;
      snoozeRule(e.data.rule as RuleKey);
    }
    navigator.serviceWorker?.addEventListener("message", onMessage);
    return () => navigator.serviceWorker?.removeEventListener("message", onMessage);
  }, []);

  return null;
}

/** Snooze a rule for the user's configured duration. Exported for UI buttons.
    Also syncs to the server so app-closed push respects the snooze. */
export function snoozeRule(rule: RuleKey) {
  mutate(d => {
    const mins = d.settings.notifPrefs.snoozeMinutes;
    d.settings.notifPrefs.snoozedUntil[rule] = new Date(Date.now() + mins * 60_000).toISOString();
  });
  import("@/lib/notify/sync-prefs").then(m => m.syncPrefsToServer()).catch(() => {});
}

"use client";
/**
 * AlertsBoot — mirrors time-sensitive insights into the Notification Centre.
 *
 * Runs after each store change (debounced): any urgent/attention insight not
 * yet in notification history is inserted, using the insight's deterministic
 * id, so the same alert can never notify twice in a day. Inserted rows sync
 * to notification_history like any other write — every device sees them.
 * Renders nothing.
 */
import { useInsights } from "@/lib/intelligence/use-insights";
import { mutate, useDB } from "@/lib/store";
import { useEffect } from "react";

/** Insight kinds worth a notification (not just an in-page card). */
const NOTIFY_KINDS = new Set([
  "low_glucose", "repeated_lows", "repeated_highs", "missed_medication",
  "weekly_med_due", "course_ending", "course_complete", "appointment",
  "blood_test", "eye_check", "foot_check"
]);

export function AlertsBoot() {
  const db = useDB();
  const insights = useInsights();

  useEffect(() => {
    // Which qualifying insights are not yet in the centre?
    const missing = insights.filter(i =>
      NOTIFY_KINDS.has(i.kind) &&
      (i.severity === "urgent" || i.severity === "attention" || i.severity === "info") &&
      !db.notifs.some(n => n.id === i.id)
    );
    if (missing.length === 0) return;   // steady state: no write, no loop
    // Small debounce so a burst of edits produces one notification batch.
    const t = setTimeout(() => {
      mutate(d => {
        for (const i of missing) {
          if (d.notifs.some(n => n.id === i.id)) continue;   // re-check inside the write
          d.notifs.push({
            id: i.id,                       // deterministic → idempotent
            at: new Date().toISOString(),
            kind: i.kind, title: i.title, body: i.body, href: i.href,
            read: false
          });
        }
      });
    }, 400);
    return () => clearTimeout(t);
  }, [insights, db.notifs]);

  return null;
}

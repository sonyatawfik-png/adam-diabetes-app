"use client";
/**
 * Delivery — the one function that actually notifies.
 * Writes to the in-app centre (deterministic id → idempotent), and when the
 * master switch is on and permission is granted, raises a system notification
 * through the service worker so it looks native on Android and iOS alike.
 */
import { mutate } from "@/lib/store";
import { RULE_COPY, type RuleKey } from "./policy";
import { warning } from "@/lib/haptics";

/**
 * Deliver one reminder. `dedupeId` makes repeat calls harmless — same id,
 * same day, one notification. Returns true if anything new was delivered.
 */
export async function deliver(rule: RuleKey, dedupeId: string, overrides?: { title?: string; body?: string; href?: string }): Promise<boolean> {
  const copy = { ...RULE_COPY[rule], ...overrides };
  let isNew = false;

  // 1. In-app centre — the record of everything that fired.
  mutate(db => {
    if (db.notifs.some(n => n.id === dedupeId)) return;
    isNew = true;
    db.notifs.push({ id: dedupeId, at: new Date().toISOString(), kind: rule, title: copy.title, body: copy.body, href: copy.href, read: false });
  });
  if (!isNew) return false;
  if (rule === "low_glucose") warning();   // firm haptic even before the banner

  // 2. System notification — best effort, never blocks the in-app path.
  try {
    if ("serviceWorker" in navigator && Notification.permission === "granted") {
      const reg = await navigator.serviceWorker.ready;
      await reg.showNotification(copy.title, {
        body: copy.body,
        icon: "/icons/icon-192.png",
        badge: "/icons/icon-192.png",
        tag: dedupeId,                                    // replaces, never stacks
        data: { link: copy.href, rule },
        // Snooze straight from the banner (Android; iOS shows on long-press).
        actions: [{ action: "snooze", title: "Snooze" }],
        ...(rule === "low_glucose" ? { requireInteraction: true, vibrate: [200, 100, 200] } : {})
      } as NotificationOptions);
    }
  } catch { /* permission revoked mid-session, unsupported browser — centre still has it */ }
  return true;
}

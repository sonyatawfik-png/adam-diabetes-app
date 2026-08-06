/**
 * Server-side Web Push — used by the emergency fan-out route.
 * Same delivery semantics as the send-reminders edge function: dead
 * subscriptions (404/410) are pruned, repeated failures back off.
 * Degrades to a no-op when VAPID keys aren't configured; the in-app
 * notification row is written regardless, so nothing is silently lost.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import webpush from "web-push";

const configured = Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
if (configured) {
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT ?? "mailto:admin@example.com",
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!
  );
}

/** Push one payload to every device a user has registered. Best effort. */
export async function pushToUser(
  admin: SupabaseClient, userId: string,
  payload: { title: string; body: string; link: string; rule?: string }
): Promise<void> {
  if (!configured) return;
  const { data: subs } = await admin.from("push_subscriptions").select("*").eq("user_id", userId);
  for (const s of subs ?? []) {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify(payload)
      );
      await admin.from("push_subscriptions").update({ last_success_at: new Date().toISOString(), failed_count: 0 }).eq("id", s.id);
    } catch (err: unknown) {
      const code = (err as { statusCode?: number })?.statusCode;
      if (code === 404 || code === 410 || s.failed_count >= 5) {
        await admin.from("push_subscriptions").delete().eq("id", s.id);
      } else {
        await admin.from("push_subscriptions").update({ failed_count: s.failed_count + 1 }).eq("id", s.id);
      }
    }
  }
}

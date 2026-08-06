"use client";
/**
 * Client-side Web Push enrolment.
 * Registers the service worker, asks permission, subscribes with the VAPID
 * public key, and stores the subscription server-side so the send-reminders
 * function can reach this device. Fully optional: every failure degrades to
 * in-app notifications only.
 */
import { getSupabase } from "@/lib/supabase/client";

/** Base64url → Uint8Array, the shape PushManager.subscribe expects. */
function urlB64ToUint8Array(base64: string): BufferSource {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/**
 * Enable push on this device. Returns a human-readable status string the
 * Settings screen can toast directly.
 */
export async function enablePush(): Promise<string> {
  const supabase = getSupabase();
  if (!supabase) return "Connect Supabase to enable reminders.";
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
    return "This browser doesn't support push notifications.";
  }
  const vapid = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  if (!vapid) return "Push isn't configured on this deployment.";

  // Permission first — never subscribe silently.
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return "Notifications stay off until you allow them.";

  const reg = await navigator.serviceWorker.register("/sw.js");
  const sub = await reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlB64ToUint8Array(vapid)
  });

  // Persist the subscription under RLS (user_id defaults via policy check).
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return "Sign in to enable reminders.";
  const json = sub.toJSON();
  const { error } = await supabase.from("push_subscriptions").upsert({
    user_id: user.id,
    endpoint: sub.endpoint,
    p256dh: json.keys?.p256dh,
    auth: json.keys?.auth,
    user_agent: navigator.userAgent.slice(0, 200)
  }, { onConflict: "endpoint" });
  return error ? `Couldn't save the subscription: ${error.message}` : "Reminders enabled on this device.";
}

/**
 * POST /api/notify/test — sends a real notification through the full
 * production pipeline (history row → push → delivery tracking), so "does it
 * work?" is answered by the same machinery real reminders use, not a mock.
 */
import { withAuth } from "@/lib/api/guard";
import { rateLimit } from "@/lib/api/rate-limit";
import { createAdminClient } from "@/lib/supabase/server";
import { pushToUser } from "@/lib/server/push";
import { NextResponse } from "next/server";

export const POST = withAuth(async (_req, { user }) => {
  rateLimit(`notify-test:${user.id}`, 5, 5 * 60_000, "The test button");
  const admin = createAdminClient();
  const { data } = await admin.from("notification_history").insert({
    user_id: user.id, kind: "check_in", title: "Test notification 👋",
    body: "This is exactly what a reminder feels like. You're all set.",
    deep_link: "/settings/notifications", status: "sent",
    scheduled_for: new Date().toISOString()
  }).select("id").single();
  await pushToUser(admin, user.id, {
    title: "Test notification 👋",
    body: "This is exactly what a reminder feels like. You're all set.",
    link: "/settings/notifications",
    ...(data?.id ? { rule: "glucose_checks" } : {})
  });
  return NextResponse.json({ ok: true });
});

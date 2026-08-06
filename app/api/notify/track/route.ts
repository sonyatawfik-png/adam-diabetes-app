/**
 * POST /api/notify/track { id, event: "delivered" | "opened" }
 * Called by the service worker (keepalive fetch) when a push arrives or is
 * tapped. Updates the caller's own notification_history row — RLS restricts
 * the update to their rows, and the grant restricts it to funnel columns.
 * This closes the delivery loop: sent → delivered → opened, per notification.
 */
import { withAuth } from "@/lib/api/guard";
import { AppError } from "@/lib/errors";
import { NextResponse } from "next/server";
import { z } from "zod";

const schema = z.object({ id: z.string().uuid(), event: z.enum(["delivered", "opened"]) });

export const POST = withAuth(async (req, { supabase }) => {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new AppError("validation_failed", "Invalid tracking event.");
  const now = new Date().toISOString();
  const patch = parsed.data.event === "delivered"
    ? { delivered_at: now, status: "delivered", status_at: now }
    : { opened_at: now, status: "opened", status_at: now };
  await supabase.from("notification_history").update(patch).eq("id", parsed.data.id);
  return NextResponse.json({ ok: true });
});

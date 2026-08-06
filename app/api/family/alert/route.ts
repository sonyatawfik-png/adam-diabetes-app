/**
 * POST /api/family/alert { kind: "low_glucose", value?: string }
 *
 * Called by Adam's own device the moment a low-glucose emergency fires
 * locally (RemindersBoot). Fans out to every ACTIVE circle member who was
 * granted emergency_alerts: an in-app notification row (their centre) plus
 * Web Push to their devices. Rate-limited to one fan-out per 30 minutes so
 * re-checks during one low don't spam the family.
 *
 * The caller can only ever alert THEIR OWN circle — the owner is taken from
 * the session, never from the request body.
 */
import { withAuth } from "@/lib/api/guard";
import { AppError } from "@/lib/errors";
import { createAdminClient } from "@/lib/supabase/server";
import { pushToUser } from "@/lib/server/push";
import { NextResponse } from "next/server";
import { z } from "zod";

const schema = z.object({ kind: z.literal("low_glucose"), value: z.string().max(20).optional() });

export const POST = withAuth(async (req, { supabase, user }) => {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new AppError("validation_failed", "Invalid alert.");

  // Who has Adam trusted with this?
  const { data: members, error } = await supabase
    .from("care_circle_members")
    .select("member_id, is_admin, emergency_alerts")
    .eq("owner_id", user.id).eq("status", "active");
  if (error) throw new AppError("upstream_error", error.message);
  const recipients = (members ?? []).filter(m => m.member_id && (m.emergency_alerts || m.is_admin));
  if (recipients.length === 0) return NextResponse.json({ notified: 0 });

  const admin = createAdminClient();
  const { data: me } = await supabase.from("patients").select("display_name").eq("id", user.id).maybeSingle();
  const name = me?.display_name ?? "Your family member";

  // Rate limit: skip if this circle was alerted within the last 30 minutes.
  const halfHourAgo = new Date(Date.now() - 30 * 60000).toISOString();
  const { data: recent } = await admin.from("notification_history")
    .select("id").eq("kind", "family_emergency").eq("related_id", user.id)
    .gte("created_at", halfHourAgo).limit(1);
  if (recent && recent.length > 0) return NextResponse.json({ notified: 0, throttled: true });

  const title = `${name} logged a low glucose`;
  const body = parsed.data.value
    ? `Reading: ${parsed.data.value}. A call or message from you might mean a lot right now.`
    : "A call or message from you might mean a lot right now.";

  let notified = 0;
  for (const m of recipients) {
    // In-app row in THEIR notification centre (service role: cross-user write).
    await admin.from("notification_history").insert({
      user_id: m.member_id, kind: "family_emergency", title, body,
      deep_link: "/family", status: "sent", related_table: "patients", related_id: user.id
    });
    await pushToUser(admin, m.member_id!, { title, body, link: "/family", rule: "low_glucose" });
    notified++;
  }
  return NextResponse.json({ notified });
});

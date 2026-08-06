/**
 * POST /api/family/invite { ownerId?, email, permissions }
 * Creates the invitation through the atomic RPC (state + audit in one
 * transaction), then sends the email: brand-new addresses get a Supabase
 * account-invite email that lands on /auth/callback; existing users see the
 * invitation in-app immediately (their Family screen and next sign-in).
 */
import { withAuth } from "@/lib/api/guard";
import { rateLimit } from "@/lib/api/rate-limit";
import { AppError } from "@/lib/errors";
import { createAdminClient } from "@/lib/supabase/server";
import { PERMISSION_KEYS } from "@/lib/family/types";
import { NextResponse } from "next/server";
import { z } from "zod";

const bodySchema = z.object({
  ownerId: z.string().uuid().optional(),           // admins may invite for an owner
  email: z.string().email().max(200),
  permissions: z.record(z.enum(PERMISSION_KEYS), z.boolean())
});

export const POST = withAuth(async (req, { supabase, user }) => {
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new AppError("validation_failed", "Check the email address and permissions.", 422, parsed.error.issues);
  const { email, permissions } = parsed.data;
  const ownerId = parsed.data.ownerId ?? user.id;

  // Two layers against invite spam (each invite can trigger a real email):
  // an in-memory burst brake, and a durable per-hour cap counted in the DB
  // so it holds across serverless instances.
  rateLimit(`invite:${user.id}`, 5, 60_000, "Inviting");
  const hourAgo = new Date(Date.now() - 3_600_000).toISOString();
  const { count } = await supabase
    .from("care_circle_members")
    .select("id", { count: "exact", head: true })
    .eq("owner_id", ownerId).gte("invited_at", hourAgo);
  if ((count ?? 0) >= 10) {
    throw new AppError("rate_limited", "That's a lot of invitations in one hour — take a breather and try again later.");
  }

  // 1. State change + audit, atomically. The RPC enforces owner/admin.
  const { data: inviteId, error } = await supabase.rpc("family_invite", {
    p_owner: ownerId, p_email: email, p_perms: permissions
  });
  if (error) {
    if (error.message.includes("one_invite_per_email")) throw new AppError("conflict", "That person is already in the list — edit their permissions instead.");
    if (error.message.includes("not allowed")) throw new AppError("forbidden", "Only the account owner or an administrator can invite.");
    if (error.message.includes("yourself")) throw new AppError("validation_failed", "That's your own email address.");
    throw new AppError("upstream_error", error.message);
  }

  // 2. The email. Best effort — the in-app invitation exists regardless.
  let emailed = false;
  try {
    const admin = createAdminClient();
    const { error: invErr } = await admin.auth.admin.inviteUserByEmail(email, {
      redirectTo: `${new URL(req.url).origin}/auth/callback?next=/family`
    });
    emailed = !invErr;   // fails for existing accounts — they see it in-app
  } catch { /* no service key on this deployment: in-app only */ }

  return NextResponse.json({ id: inviteId, emailed });
});

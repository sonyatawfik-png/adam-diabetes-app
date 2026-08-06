/**
 * GET /api/family — the whole sharing picture for the signed-in user:
 *  - circle:      members/invites of MY circle (I'm the owner or an admin)
 *  - invitations: pending invites addressed to ME
 *  - sharedWithMe: active circles where I'm a member (people I can view)
 * One round-trip powers the entire Family screen.
 */
import { withAuth } from "@/lib/api/guard";
import { AppError } from "@/lib/errors";
import { NextResponse } from "next/server";

export const GET = withAuth(async (_req, { supabase, user }) => {
  // RLS on care_circle_members already scopes this to rows the caller may
  // see; we just sort them into the three buckets client-side needs.
  const { data, error } = await supabase
    .from("care_circle_members").select("*").order("invited_at", { ascending: false });
  if (error) throw new AppError("upstream_error", error.message);

  const rows = data ?? [];
  const email = (user.email ?? "").toLowerCase();
  return NextResponse.json({
    circle: rows.filter(r => r.owner_id === user.id),
    invitations: rows.filter(r =>
      r.status === "pending" && r.owner_id !== user.id &&
      (r.member_id === user.id || r.invite_email.toLowerCase() === email)),
    sharedWithMe: rows.filter(r => r.status === "active" && r.member_id === user.id)
  });
});

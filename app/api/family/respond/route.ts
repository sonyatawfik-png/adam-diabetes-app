/**
 * POST /api/family/respond { id, accept } — accept or decline an invitation
 * addressed to the signed-in user. Atomic RPC handles state + audit.
 */
import { withAuth } from "@/lib/api/guard";
import { AppError } from "@/lib/errors";
import { NextResponse } from "next/server";
import { z } from "zod";

const schema = z.object({ id: z.string().uuid(), accept: z.boolean() });

export const POST = withAuth(async (req, { supabase }) => {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new AppError("validation_failed", "Invalid response.");
  const { error } = await supabase.rpc("family_respond", {
    p_id: parsed.data.id, p_accept: parsed.data.accept
  });
  if (error) throw new AppError("not_found", "That invitation isn't available any more.");
  return NextResponse.json({ ok: true });
});

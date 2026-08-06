/**
 * PATCH  /api/family/member { id, permissions } — change permissions
 * DELETE /api/family/member?id=…               — revoke access
 * Both delegate to the atomic RPCs so the audit entry is guaranteed.
 */
import { withAuth } from "@/lib/api/guard";
import { AppError } from "@/lib/errors";
import { PERMISSION_KEYS } from "@/lib/family/types";
import { NextResponse } from "next/server";
import { z } from "zod";

const patchSchema = z.object({
  id: z.string().uuid(),
  permissions: z.record(z.enum(PERMISSION_KEYS), z.boolean())
});

export const PATCH = withAuth(async (req, { supabase }) => {
  const parsed = patchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new AppError("validation_failed", "Invalid permission update.");
  const { error } = await supabase.rpc("family_update_permissions", {
    p_id: parsed.data.id, p_perms: parsed.data.permissions
  });
  if (error) throw new AppError(error.message.includes("not allowed") ? "forbidden" : "upstream_error", error.message);
  return NextResponse.json({ ok: true });
});

export const DELETE = withAuth(async (req, { supabase }) => {
  const id = new URL(req.url).searchParams.get("id");
  if (!id) throw new AppError("validation_failed", "Missing member id.");
  const { error } = await supabase.rpc("family_revoke", { p_id: id });
  if (error) throw new AppError(error.message.includes("not allowed") ? "forbidden" : "upstream_error", error.message);
  return NextResponse.json({ ok: true });
});

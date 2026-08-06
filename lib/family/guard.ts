/**
 * Permission middleware for family API routes.
 * Server-side, explicit checks with readable errors — RLS remains the
 * backstop underneath, so a bug here fails closed, not open.
 */
import { AppError } from "@/lib/errors";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { PermissionKey } from "./types";

/**
 * Assert the caller may act on `ownerId`'s data with `perm`.
 * Owners always pass; members need an active row with the permission
 * (or admin). Throws a typed 403 otherwise.
 */
export async function requirePermission(
  supabase: SupabaseClient, callerId: string, ownerId: string, perm: PermissionKey
): Promise<void> {
  if (callerId === ownerId) return;
  // The caller's own RLS lets them see exactly their circle rows — enough
  // to answer "what am I allowed to do for this owner?".
  const { data, error } = await supabase
    .from("care_circle_members")
    .select("is_admin," + perm)
    .eq("owner_id", ownerId).eq("member_id", callerId).eq("status", "active")
    .maybeSingle();
  if (error) throw new AppError("upstream_error", error.message);
  const row = data as Record<string, boolean> | null;
  if (!row || !(row.is_admin || row[perm])) {
    throw new AppError("forbidden", "Adam hasn't shared this with you.");
  }
}

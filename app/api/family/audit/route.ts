/**
 * GET /api/family/audit — the sharing history the caller may see
 * (their own circle as owner/admin, plus events about themselves).
 * RLS does the scoping; this route just orders and caps it.
 */
import { withAuth } from "@/lib/api/guard";
import { AppError } from "@/lib/errors";
import { NextResponse } from "next/server";

export const GET = withAuth(async (_req, { supabase }) => {
  const { data, error } = await supabase
    .from("sharing_audit_log").select("*").order("at", { ascending: false }).limit(200);
  if (error) throw new AppError("upstream_error", error.message);
  return NextResponse.json({ entries: data ?? [] });
});

/**
 * GET /api/export — full export of the signed-in user's data as JSON.
 *
 * On-demand counterpart to the nightly backup: same shape, same tables,
 * fetched under the caller's own RLS so it is impossible to receive anyone
 * else's rows. Returned as a download (Content-Disposition) named by date.
 */
import { withAuth } from "@/lib/api/guard";
import { AppError } from "@/lib/errors";
import { NextResponse } from "next/server";

/** Every user-owned table worth carrying out the door. */
const TABLES = [
  "patients", "glucose_readings", "insulin_doses", "meals", "weights",
  "bp_readings", "water_intake", "exercise_sessions", "medications",
  "appointments", "doctors", "blood_tests", "notes", "notification_history"
] as const;

export const GET = withAuth(async (_req, { supabase, user }) => {
  const dump: Record<string, unknown> = {
    exported_at: new Date().toISOString(),
    user_id: user.id,
    format_version: 1
  };

  // Sequential keeps memory flat; a personal dataset is small anyway.
  for (const table of TABLES) {
    const { data, error } = await supabase.from(table).select("*").limit(50_000);
    if (error) throw new AppError("upstream_error", `Export failed reading ${table}: ${error.message}`);
    dump[table] = data ?? [];
  }

  const body = JSON.stringify(dump, null, 2);
  return new NextResponse(body, {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="glucotrack-export-${new Date().toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "no-store"          // health data: never cache
    }
  });
});

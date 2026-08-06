/**
 * Edge Function: backup-export
 * Invoked nightly by pg_cron (see 0003_scheduled_jobs.sql).
 *
 * Writes one JSON snapshot per user to the private `backups` bucket:
 *   backups/<user_id>/<YYYY-MM-DD>.json
 * and prunes snapshots older than 30 days.
 *
 * This is the *user-facing* backup layer — human-readable, downloadable,
 * restorable anywhere. Disaster recovery for the database itself is
 * Supabase point-in-time recovery, configured in the dashboard; the two
 * layers are deliberately independent.
 */
import { createClient } from "npm:@supabase/supabase-js@2";

const supabase = createClient(
  Deno.env.get("SB_URL")!,
  Deno.env.get("SB_SERVICE_ROLE_KEY")!
);

/** Tables included in a user snapshot — mirrors /api/export. */
const TABLES = [
  "patients", "glucose_readings", "insulin_doses", "meals", "weights",
  "bp_readings", "water_intake", "exercise_sessions", "medications",
  "appointments", "doctors", "blood_tests", "notes", "notification_history"
] as const;

const RETENTION_DAYS = 30;

/** Dump every table for one user into a single JSON object. */
async function snapshotUser(userId: string): Promise<Record<string, unknown>> {
  const dump: Record<string, unknown> = {
    exported_at: new Date().toISOString(),
    user_id: userId,
    format_version: 1
  };
  for (const table of TABLES) {
    // Service role bypasses RLS, so scope every query by user_id explicitly.
    const { data, error } = await supabase.from(table).select("*").eq(
      table === "patients" ? "id" : "user_id", userId
    ).limit(50_000);
    if (error) throw new Error(`${table}: ${error.message}`);
    dump[table] = data ?? [];
  }
  return dump;
}

/** Delete this user's snapshots older than the retention window. */
async function pruneOld(userId: string): Promise<void> {
  const { data: files } = await supabase.storage.from("backups").list(userId);
  const cutoff = Date.now() - RETENTION_DAYS * 86_400_000;
  const stale = (files ?? [])
    .filter(f => new Date(f.name.replace(".json", "")).getTime() < cutoff)
    .map(f => `${userId}/${f.name}`);
  if (stale.length) await supabase.storage.from("backups").remove(stale);
}

Deno.serve(async (req) => {
  // Cron-only: reject anything without the service key.
  const auth = req.headers.get("Authorization") ?? "";
  if (!auth.includes(Deno.env.get("SB_SERVICE_ROLE_KEY")!)) {
    return new Response(JSON.stringify({ error: "forbidden" }), { status: 403 });
  }

  const today = new Date().toISOString().slice(0, 10);
  const { data: users, error } = await supabase.from("patients").select("id");
  if (error) return new Response(JSON.stringify({ error: error.message }), { status: 500 });

  let ok = 0, failed = 0;
  for (const u of users ?? []) {
    try {
      const dump = await snapshotUser(u.id);
      const { error: upErr } = await supabase.storage
        .from("backups")
        .upload(`${u.id}/${today}.json`, new Blob([JSON.stringify(dump)], { type: "application/json" }),
          { upsert: true });                    // re-runs overwrite, not duplicate
      if (upErr) throw upErr;
      await pruneOld(u.id);
      ok++;
    } catch (e) {
      // One user's failure never blocks the rest of the fleet.
      console.error(`[backup] user ${u.id} failed:`, e);
      failed++;
    }
  }
  return new Response(JSON.stringify({ ok: true, backed_up: ok, failed }), {
    headers: { "Content-Type": "application/json" }
  });
});

/**
 * GET /api/summary?days=14 — server-computed clinical summary.
 *
 * The numbers behind the Doctor Summary, computed from the database rather
 * than the device, so a fresh browser (or the printable report emailed from
 * anywhere) agrees with every synced device. Read-only, RLS-scoped.
 */
import { withAuth } from "@/lib/api/guard";
import { AppError } from "@/lib/errors";
import { NextResponse } from "next/server";

export const GET = withAuth(async (req, { supabase }) => {
  // Clamp the window: 1–90 days, default 14. Bad input is a 422, not a 500.
  const url = new URL(req.url);
  const days = Number(url.searchParams.get("days") ?? 14);
  if (!Number.isFinite(days) || days < 1 || days > 90) {
    throw new AppError("validation_failed", "days must be between 1 and 90");
  }
  const since = new Date(Date.now() - days * 86_400_000).toISOString();

  // Targets come from the patient profile (canonical mmol/L).
  const { data: patient, error: pErr } = await supabase
    .from("patients").select("target_low_mmol, target_high_mmol, unit_pref, display_name").single();
  if (pErr) throw new AppError("upstream_error", pErr.message);

  const { data: readings, error: rErr } = await supabase
    .from("glucose_readings")
    .select("taken_at, value_mmol, context")
    .gte("taken_at", since)
    .is("deleted_at", null)
    .order("taken_at");
  if (rErr) throw new AppError("upstream_error", rErr.message);

  const { data: doses, error: dErr } = await supabase
    .from("insulin_doses").select("units").gte("taken_at", since).is("deleted_at", null);
  if (dErr) throw new AppError("upstream_error", dErr.message);

  // Statistics — same formulas as lib/medical.ts, computed on canonical units.
  const values = (readings ?? []).map(r => Number(r.value_mmol));
  const n = values.length;
  const mean = n ? values.reduce((a, b) => a + b, 0) / n : 0;
  const sd = n ? Math.sqrt(values.reduce((a, v) => a + (v - mean) ** 2, 0) / n) : 0;
  const lo = Number(patient.target_low_mmol), hi = Number(patient.target_high_mmol);
  const below = values.filter(v => v < lo).length;
  const above = values.filter(v => v > hi).length;

  return NextResponse.json({
    window_days: days,
    patient: patient.display_name,
    readings_count: n,
    readings_per_day: n ? +(n / days).toFixed(1) : 0,
    mean_mmol: +mean.toFixed(1),
    sd_mmol: +sd.toFixed(1),
    cv_percent: mean ? +((sd / mean) * 100).toFixed(0) : 0,
    gmi_percent: n ? +(3.31 + 0.02392 * mean * 18.016).toFixed(1) : null,
    time_in_range: n ? {
      below_pct: Math.round((below / n) * 100),
      in_pct: Math.round(((n - below - above) / n) * 100),
      above_pct: Math.round((above / n) * 100)
    } : null,
    low_events: (readings ?? []).filter(r => Number(r.value_mmol) < lo)
      .map(r => ({ at: r.taken_at, value_mmol: Number(r.value_mmol), context: r.context })),
    total_insulin_units: (doses ?? []).reduce((a, d) => a + Number(d.units), 0)
  });
});

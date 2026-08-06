/**
 * GET /api/family/data?owner=<uuid>&scope=glucose|medications|appointments|summary
 *
 * The window a family member looks through. Two independent walls:
 *  1. requirePermission — explicit middleware check with a readable error.
 *  2. RLS share policies — the caller's own session runs the queries, so
 *     even a bug in (1) cannot return rows the database wouldn't allow.
 * "summary" reuses the same statistics as /api/summary, gated by view_reports.
 */
import { withAuth } from "@/lib/api/guard";
import { requirePermission } from "@/lib/family/guard";
import { AppError } from "@/lib/errors";
import { NextResponse } from "next/server";

export const GET = withAuth(async (req, { supabase, user }) => {
  const url = new URL(req.url);
  const owner = url.searchParams.get("owner");
  const scope = url.searchParams.get("scope");
  if (!owner || !scope) throw new AppError("validation_failed", "owner and scope are required");

  if (scope === "glucose") {
    await requirePermission(supabase, user.id, owner, "view_glucose");
    const since = new Date(Date.now() - 14 * 86400000).toISOString();
    const { data, error } = await supabase.from("glucose_readings")
      .select("taken_at, value_mmol, context").eq("user_id", owner)
      .gte("taken_at", since).is("deleted_at", null)
      .order("taken_at", { ascending: false }).limit(100);
    if (error) throw new AppError("upstream_error", error.message);
    return NextResponse.json({ readings: data ?? [] });
  }

  if (scope === "medications") {
    await requirePermission(supabase, user.id, owner, "view_medications");
    const { data, error } = await supabase.from("medications")
      .select("name, strength, form, is_insulin, note").eq("user_id", owner)
      .is("deleted_at", null).order("is_insulin", { ascending: false });
    if (error) throw new AppError("upstream_error", error.message);
    return NextResponse.json({ medications: data ?? [] });
  }

  if (scope === "appointments") {
    await requirePermission(supabase, user.id, owner, "view_appointments");
    const { data, error } = await supabase.from("appointments")
      .select("scheduled_at, purpose, status").eq("user_id", owner)
      .gte("scheduled_at", new Date().toISOString()).is("deleted_at", null)
      .order("scheduled_at").limit(20);
    if (error) throw new AppError("upstream_error", error.message);
    return NextResponse.json({ appointments: data ?? [] });
  }

  if (scope === "summary") {
    await requirePermission(supabase, user.id, owner, "view_reports");
    const since = new Date(Date.now() - 14 * 86400000).toISOString();
    const [{ data: p }, { data: readings, error }] = await Promise.all([
      supabase.from("patients").select("display_name, target_low_mmol, target_high_mmol").eq("id", owner).maybeSingle(),
      supabase.from("glucose_readings").select("value_mmol").eq("user_id", owner).gte("taken_at", since).is("deleted_at", null)
    ]);
    if (error) throw new AppError("upstream_error", error.message);
    const values = (readings ?? []).map(r => Number(r.value_mmol));
    const n = values.length;
    const mean = n ? values.reduce((a, b) => a + b, 0) / n : 0;
    const lo = Number(p?.target_low_mmol ?? 3.9), hi = Number(p?.target_high_mmol ?? 10);
    const below = values.filter(v => v < lo).length, above = values.filter(v => v > hi).length;
    return NextResponse.json({
      name: p?.display_name ?? "—", window_days: 14, readings_count: n,
      mean_mmol: +mean.toFixed(1),
      tir: n ? { below: Math.round(below / n * 100), in: Math.round((n - below - above) / n * 100), above: Math.round(above / n * 100) } : null
    });
  }

  if (scope === "safety") {
    // The same trust that receives the emergency alert may read the plan.
    await requirePermission(supabase, user.id, owner, "emergency_alerts");
    const [{ data: sp }, { data: meds }] = await Promise.all([
      supabase.from("safety_plans").select("plan, updated_at").eq("user_id", owner).maybeSingle(),
      supabase.from("medications").select("name, strength, is_insulin").eq("user_id", owner).is("deleted_at", null)
    ]);
    return NextResponse.json({ plan: sp?.plan ?? null, updated_at: sp?.updated_at ?? null, medications: meds ?? [] });
  }

  throw new AppError("validation_failed", "Unknown scope");
});

/**
 * Metrics — the pure computation layer of the intelligence system.
 *
 * Every function here is deterministic: DB in, numbers out, no side effects,
 * no I/O. The alerts engine and the UI both consume these, so a number shown
 * on the Dashboard and the number that fired an alert can never disagree.
 * All glucose maths runs on canonical mmol/L; display conversion stays at
 * the edge (lib/medical.ts).
 */
import { mean, timeInRange } from "@/lib/medical";
import type { DB, Slot } from "@/lib/store";
import { readingsSince } from "@/lib/store";

/* ── Glucose averages ─────────────────────────────────────────────────── */

/** Mean glucose (mmol/L) over the trailing `days`. 0 when no data. */
export function averageGlucose(db: DB, days: number): number {
  return mean(readingsSince(db, days).map(r => r.mmol));
}

/** Convenience wrappers the spec names explicitly. */
export const weeklyAverage = (db: DB) => averageGlucose(db, 7);
export const monthlyAverage = (db: DB) => averageGlucose(db, 30);

/**
 * Estimated HbA1c (%) from mean glucose — the ADAG regression
 * (HbA1c = (mean mg/dL + 46.7) / 28.7). Distinct from GMI (lib/medical.ts):
 * both are estimates; clinics may quote either. Returns null with < 14 days
 * of data rather than an overconfident number.
 */
export function estimatedHba1c(db: DB): number | null {
  const values = readingsSince(db, 30).map(r => r.mmol);
  if (values.length < 14) return null;
  const meanMgdl = mean(values) * 18.016;
  return +((meanMgdl + 46.7) / 28.7).toFixed(1);
}

/** Time in range over trailing `days` — {below, inRange, above} percentages. */
export function tir(db: DB, days: number) {
  return timeInRange(readingsSince(db, days).map(r => r.mmol), db.settings.targetLow, db.settings.targetHigh);
}

/* ── Medication compliance ────────────────────────────────────────────── */

/**
 * Logging compliance over the last 7 full days: doses actually recorded vs
 * doses the insulin schedule expects. Honest framing — the app can only see
 * what was logged, so this measures the record, not the body.
 */
export function medicationCompliance(db: DB): { expected: number; logged: number; pct: number } {
  const DAYS = 7;
  // Expected insulin events/day = sum of scheduled slots across insulin meds.
  const perDay = db.meds
    .filter(m => m.isInsulin && Array.isArray(m.schedule))
    .reduce((a, m) => a + (m.schedule as Slot[]).length, 0);
  const expected = perDay * DAYS;
  const cutoff = Date.now() - DAYS * 86400000;
  const logged = db.doses.filter(d => new Date(d.takenAt).getTime() >= cutoff).length;
  return { expected, logged, pct: expected ? Math.min(100, Math.round((logged / expected) * 100)) : 100 };
}

/* ── Trends (least-squares slope) ─────────────────────────────────────── */

/**
 * Ordinary least-squares slope of (time, value) points, returned per WEEK.
 * Null when fewer than 3 points — two points make a line, not a trend.
 */
export function slopePerWeek(points: { at: string; value: number }[]): number | null {
  if (points.length < 3) return null;
  const xs = points.map(p => new Date(p.at).getTime() / 604800000);   // ms → weeks
  const ys = points.map(p => p.value);
  const mx = mean(xs), my = mean(ys);
  const denom = xs.reduce((a, x) => a + (x - mx) ** 2, 0);
  if (denom === 0) return null;
  const num = xs.reduce((a, x, i) => a + (x - mx) * (ys[i] - my), 0);
  return +(num / denom).toFixed(2);
}

/** Weight trend over 30 days: kg/week slope + latest value. */
export function weightTrend(db: DB): { latest: number | null; kgPerWeek: number | null } {
  const cutoff = Date.now() - 30 * 86400000;
  const pts = db.weights
    .filter(w => new Date(w.at).getTime() >= cutoff)
    .sort((a, b) => a.at.localeCompare(b.at))
    .map(w => ({ at: w.at, value: w.kg }));
  return { latest: pts.length ? pts[pts.length - 1].value : null, kgPerWeek: slopePerWeek(pts) };
}

/** BP trend: mean of the latest 4 readings vs the 4 before — Δ systolic/diastolic. */
export function bpTrend(db: DB): { sys: number; dia: number; dSys: number | null; dDia: number | null } {
  const sorted = [...db.bps].sort((a, b) => b.at.localeCompare(a.at));
  const recent = sorted.slice(0, 4), prior = sorted.slice(4, 8);
  const m = (xs: typeof sorted, k: "sys" | "dia") => (xs.length ? Math.round(mean(xs.map(x => x[k]))) : 0);
  return {
    sys: m(recent, "sys"), dia: m(recent, "dia"),
    dSys: prior.length >= 2 ? m(recent, "sys") - m(prior, "sys") : null,
    dDia: prior.length >= 2 ? m(recent, "dia") - m(prior, "dia") : null
  };
}

/* ── BMI ──────────────────────────────────────────────────────────────── */

/** BMI from latest weight + profile height, with the WHO band label. */
export function bmi(db: DB): { value: number; band: string } | null {
  const w = [...db.weights].sort((a, b) => b.at.localeCompare(a.at))[0];
  const h = db.settings.heightCm;
  if (!w || !h) return null;
  const v = +(w.kg / (h / 100) ** 2).toFixed(1);
  const band = v < 18.5 ? "Underweight" : v < 25 ? "Healthy range" : v < 30 ? "Overweight" : "Obesity range";
  return { value: v, band };
}

/* ── Insulin totals ───────────────────────────────────────────────────── */

/** Total units per calendar day for the trailing `days` (chart-ready, oldest first). */
export function dailyInsulinTotals(db: DB, days: number): { date: string; units: number }[] {
  const out: { date: string; units: number }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    const units = db.doses
      .filter(x => x.takenAt.slice(0, 10) === key)
      .reduce((a, b) => a + b.units, 0);
    out.push({ date: key, units: +units.toFixed(1) });
  }
  return out;
}

/* ── Week-over-week comparison (feeds trends + improvements) ──────────── */

/** One label's worth of change between the last 7 days and the 7 before. */
export interface WeekDelta { label: string; now: number; prev: number; delta: number; goodWhen: "down" | "up"; unit: string; }

/**
 * The week-over-week scoreboard: TIR, average, lows, weight slope proxy.
 * "goodWhen" lets the UI colour a delta as improvement without re-encoding
 * clinical direction in the view layer.
 */
export function weekOverWeek(db: DB): WeekDelta[] {
  const nowR = readingsSince(db, 7).map(r => r.mmol);
  const prevR = readingsSince(db, 14).filter(r => new Date(r.takenAt).getTime() < Date.now() - 7 * 86400000).map(r => r.mmol);
  const { targetLow, targetHigh } = db.settings;
  const tirNow = timeInRange(nowR, targetLow, targetHigh).inRange;
  const tirPrev = timeInRange(prevR, targetLow, targetHigh).inRange;
  const lowsNow = nowR.filter(v => v < targetLow).length;
  const lowsPrev = prevR.filter(v => v < targetLow).length;
  return [
    { label: "Time in your zone", now: tirNow, prev: tirPrev, delta: tirNow - tirPrev, goodWhen: "up", unit: "%" },
    { label: "Average glucose", now: +mean(nowR).toFixed(1), prev: +mean(prevR).toFixed(1), delta: +(mean(nowR) - mean(prevR)).toFixed(1), goodWhen: "down", unit: " mmol/L" },
    { label: "Low readings", now: lowsNow, prev: lowsPrev, delta: lowsNow - lowsPrev, goodWhen: "down", unit: "" }
  ];
}

/**
 * Report data builders — everything a report shows, computed in one place.
 * Pure functions over the store + intelligence metrics: same inputs, same
 * report, every time. The page layer only lays out what these return.
 */
import {
  averageGlucose, bmi, bpTrend, dailyInsulinTotals, estimatedHba1c,
  medicationCompliance, tir, weekOverWeek, weightTrend
} from "@/lib/intelligence/metrics";
import { evaluate } from "@/lib/intelligence/alerts";
import { gmi, mean } from "@/lib/medical";
import type { DB } from "@/lib/store";
import { daysOfSupply, projectedUsage, stockOf } from "@/lib/inventory";
import { readingsSince } from "@/lib/store";

/** Human label for a trailing window, e.g. "23 Jul – 5 Aug 2026". */
export function windowLabel(days: number): string {
  const to = new Date();
  const from = new Date(Date.now() - days * 86400000);
  const f = (d: Date, y = false) => d.toLocaleDateString([], { day: "numeric", month: "short", ...(y ? { year: "numeric" } : {}) });
  return `${f(from)} – ${f(to, true)}`;
}

/** Core glucose statistics over a window — the block most reports open with. */
export function glucoseStats(db: DB, days: number, skipDays = 0) {
  // With skipDays: the window [days ago → skipDays ago] — used for trend
  // comparisons (current fortnight vs the one before).
  const cutoff = Date.now() - skipDays * 86400000;
  const readings = readingsSince(db, days).filter(r => new Date(r.takenAt).getTime() <= cutoff);
  const values = readings.map(r => r.mmol);
  const avg = mean(values);
  const sd = values.length ? Math.sqrt(mean(values.map(v => (v - avg) ** 2))) : 0;
  const lows = readings.filter(r => r.mmol < db.settings.targetLow);
  return {
    readings, values, count: values.length,
    perDay: values.length ? +(values.length / days).toFixed(1) : 0,
    avg: +avg.toFixed(1), sd: +sd.toFixed(1),
    cv: avg ? Math.round((sd / avg) * 100) : 0,
    gmi: values.length ? +gmi(avg).toFixed(1) : null,
    tir: tir(db, days), lows
  };
}

/** Daily mean series for trend charts (oldest → newest, gaps skipped). */
export function dailyAverages(db: DB, days: number): { d: string; avg: number }[] {
  const byDay = new Map<string, number[]>();
  readingsSince(db, days).forEach(r => {
    const k = r.takenAt.slice(0, 10);
    byDay.set(k, [...(byDay.get(k) ?? []), r.mmol]);
  });
  return [...byDay.entries()].sort().map(([k, vs]) => ({
    d: new Date(k).toLocaleDateString([], { day: "numeric", month: "short" }),
    avg: +mean(vs).toFixed(1)
  }));
}

/** Monthly mean series — the yearly report's spine. */
export function monthlyAverages(db: DB): { m: string; avg: number }[] {
  const byMonth = new Map<string, number[]>();
  readingsSince(db, 365).forEach(r => {
    const k = r.takenAt.slice(0, 7);
    byMonth.set(k, [...(byMonth.get(k) ?? []), r.mmol]);
  });
  return [...byMonth.entries()].sort().map(([k, vs]) => ({
    m: new Date(k + "-01").toLocaleDateString([], { month: "short" }),
    avg: +mean(vs).toFixed(1)
  }));
}

/** Everything the layouts pull, precomputed once per render. */
export function reportBundle(db: DB) {
  return {
    stats14: glucoseStats(db, 14), stats7: glucoseStats(db, 7),
    stats30: glucoseStats(db, 30), stats90: glucoseStats(db, 90), stats365: glucoseStats(db, 365),
    avg30: averageGlucose(db, 30),
    eHba1c: estimatedHba1c(db),
    compliance: medicationCompliance(db),
    weight: weightTrend(db), bp: bpTrend(db), bmi: bmi(db),
    insulin14: dailyInsulinTotals(db, 14),
    wow: weekOverWeek(db),
    insights: evaluate(db),
    hba1cHistory: db.labs.filter(l => l.test === "hba1c").sort((a, b) => a.at.localeCompare(b.at)),
    latestPanel: [...db.labs].sort((a, b) => b.at.localeCompare(a.at))
  };
}

/**
 * Discussion points — the "recommendations" section, deliberately framed as
 * data-driven items to raise with the care team. The app observes patterns;
 * it never prescribes. Derived from the same rules engine as the alerts.
 */
export function discussionPoints(db: DB, scope: "glucose" | "meds" | "weight" | "bp" | "labs" | "all"): string[] {
  const out: string[] = [];
  const b = reportBundle(db);
  const inScope = (s: typeof scope) => scope === "all" || scope === s;

  if (inScope("glucose")) {
    if (b.stats14.lows.length >= 2)
      out.push(`${b.stats14.lows.length} readings below target in 14 days — timing details are in the low-events log; worth reviewing together.`);
    if (b.stats14.cv > 36)
      out.push(`Glucose variability (CV ${b.stats14.cv}%) is above the commonly cited 36% stability guide — a pattern discussion may help.`);
    const tirDelta = b.wow.find(w => w.label === "Time in your zone");
    if (tirDelta && tirDelta.delta >= 5)
      out.push(`Time in range improved ${tirDelta.delta}% week-over-week — whatever changed recently appears to be working.`);
    if (b.eHba1c !== null && b.hba1cHistory.length)
      out.push(`Estimated HbA1c (${b.eHba1c}%) vs last lab result (${b.hba1cHistory[b.hba1cHistory.length - 1].value}%) — a lab draw would anchor the estimate.`);
  }
  if (inScope("meds")) {
    if (b.compliance.pct >= 90) out.push(`${b.compliance.pct}% of expected insulin doses logged this week — the record is reliable.`);
    else if (b.compliance.expected > 0) out.push(`${b.compliance.pct}% of expected doses logged — gaps may be missed logs or missed doses; worth clarifying.`);
    const low = db.meds.filter(m => daysOfSupply(m, db) <= 7);
    if (low.length) out.push(`Refills due within a week: ${low.map(m => m.name).join(", ")}.`);
    const expired = db.meds.filter(m => stockOf(m, db)?.status === "expired");
    if (expired.length) out.push(`Past expiry: ${expired.map(m => m.name).join(", ")} — replacement recommended before further use.`);
    const course = db.meds.find(m => m.courseEndsAt);
    if (course) out.push(`${course.name} course ${new Date(course.courseEndsAt!) <= new Date() ? "completed" : "in progress"} — confirm whether follow-up is needed.`);
  }
  if (inScope("weight")) {
    if (b.weight.kgPerWeek !== null && b.weight.kgPerWeek < 0)
      out.push(`Weight trending ${Math.abs(b.weight.kgPerWeek)} kg/week down over 30 days — gradual and sustainable.`);
    if (b.bmi) out.push(`BMI ${b.bmi.value} (${b.bmi.band.toLowerCase()}) — context for medication and target discussions.`);
  }
  if (inScope("bp")) {
    if (b.bp.dSys !== null && b.bp.dSys < 0) out.push(`Systolic trending down (${b.bp.dSys} mmHg vs prior readings).`);
    if (b.bp.sys >= 130) out.push(`Recent mean ${b.bp.sys}/${b.bp.dia} mmHg sits in the elevated band — worth a clinic measurement.`);
  }
  if (inScope("labs")) {
    const due = b.insights.filter(i => ["blood_test", "eye_check", "foot_check"].includes(i.kind));
    due.forEach(d => out.push(`${d.title} — ${d.body}`));
    const flagged = b.latestPanel.filter(l =>
      (l.refHigh !== undefined && l.value > l.refHigh) || (l.refLow !== undefined && l.value < l.refLow));
    if (flagged.length) out.push(`Out-of-range on last panel: ${flagged.map(f => f.test.toUpperCase()).join(", ")} — flagged for review, not diagnosis.`);
  }
  return out;
}

/**
 * Alerts — the rules engine of the intelligence system.
 *
 * evaluate(db) walks a fixed set of clinical-safety and housekeeping rules
 * and returns typed Insights, deterministically, from the same store the UI
 * renders. Nothing here is directive: alerts surface patterns and dates and
 * always route the person to their own data or their care team — the app
 * records and notices; dosing and diagnosis stay with the clinicians.
 *
 * Severity ladder:
 *   urgent    — needs eyes now (current low glucose)
 *   attention — worth acting on today (patterns, due dates)
 *   info      — scheduled housekeeping (screenings coming due)
 *   positive  — improvements worth naming (people persist at what's noticed)
 */
import { classify, toDisplay, unitLabel } from "@/lib/medical";
import type { DB, Slot } from "@/lib/store";
import { latestReading, readingsSince, todayISO } from "@/lib/store";
import { medicationCompliance, weekOverWeek, weightTrend } from "./metrics";
import { stockOf } from "@/lib/inventory";

export type Severity = "urgent" | "attention" | "info" | "positive";
export interface Insight {
  /** Deterministic id — same rule + same day = same id (dedupe key). */
  id: string;
  severity: Severity;
  kind: string;
  title: string;
  body: string;
  href: string;
}

/** Days after which each screening is considered due. */
const SCREENING_DUE_DAYS = { hba1cAt: 90, eyeCheckAt: 365, footCheckAt: 180 } as const;
const SLOT_HOURS: Record<Slot, number> = { morning: 9, lunch: 13, dinner: 19, bedtime: 23 };

/** Whole days since an ISO timestamp. */
const daysSince = (iso: string) => Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);

/**
 * Run every rule against the current store. Pure and cheap (a few array
 * passes over two weeks of personal data), so callers can re-evaluate on
 * every change — that is what makes the system "automatic".
 */
export function evaluate(db: DB): Insight[] {
  const out: Insight[] = [];
  const s = db.settings;
  const today = todayISO();
  const unit = unitLabel(s.unit);

  /* ── 1. Low glucose, right now ──────────────────────────────────────── */
  // The latest reading is below range and recent (< 3 h): the one urgent rule.
  const latest = latestReading(db);
  if (latest && classify(latest.mmol, s.targetLow, s.targetHigh) === "low"
      && Date.now() - new Date(latest.takenAt).getTime() < 3 * 3600000) {
    out.push({
      id: `low-now-${latest.id}`, severity: "urgent", kind: "low_glucose",
      title: `Low reading — ${toDisplay(latest.mmol, s.unit)} ${unit}`,
      body: "Treat it as you and your care team have planned, then re-check.",
      href: "/check/spot"
    });
  }

  /* ── 2. Repeated lows (7 days) ──────────────────────────────────────── */
  const week = readingsSince(db, 7);
  const lows = week.filter(r => r.mmol < s.targetLow);
  if (lows.length >= 2) {
    out.push({
      id: `repeat-lows-${today}`, severity: "attention", kind: "repeated_lows",
      title: `${lows.length} lows this week`,
      body: "A pattern worth bringing to your care team — the log has the details.",
      href: "/day"
    });
  }

  /* ── 3. Repeated highs, same slot (7 days) ──────────────────────────── */
  // Three or more highs in the same context is a pattern, not noise.
  const highsByContext = new Map<string, number>();
  week.filter(r => r.mmol > s.targetHigh)
      .forEach(r => highsByContext.set(r.context, (highsByContext.get(r.context) ?? 0) + 1));
  const entries = Array.from(highsByContext.entries());
  for (const [context, count] of entries) {
    if (count >= 3) {
      out.push({
        id: `repeat-highs-${context}-${today}`, severity: "attention", kind: "repeated_highs",
        title: `${count} high ${context.replace("_", "-")} readings this week`,
        body: "Recurring highs at the same time of day are useful to show your doctor.",
        href: "/graphs"
      });
    }
  }

  /* ── 4. Missed medication (today, slot passed, nothing logged) ──────── */
  const nowH = new Date().getHours();
  for (const med of db.meds) {
    if (!Array.isArray(med.schedule)) continue;
    for (const slot of med.schedule) {
      // Grace period: only flag once the slot is 2+ hours behind.
      if (nowH < SLOT_HOURS[slot] + 2) continue;
      const logged = med.isInsulin
        // Insulin: a dose recorded today in that slot's window counts.
        ? db.doses.some(d => d.takenAt.slice(0, 10) === today
            && Math.abs(new Date(d.takenAt).getHours() - SLOT_HOURS[slot]) <= 3)
        // Tablets: completing the slot's check-in is the best signal we have.
        : (db.checksDone[today] ?? []).includes(slot);
      if (!logged) {
        out.push({
          id: `missed-${med.id}-${slot}-${today}`, severity: "attention", kind: "missed_medication",
          title: `${med.name} — ${slot} not logged`,
          body: "If you took it, a quick log keeps the record honest. If not — it may not be too late.",
          href: med.isInsulin ? "/injections" : "/meds"
        });
      }
    }
  }

  /* ── 5. Ozempic (weekly) due tomorrow ───────────────────────────────── */
  for (const med of db.meds) {
    if (med.schedule !== "weekly" || !med.lastTakenAt) continue;
    const d = daysSince(med.lastTakenAt);
    if (d === 6) {
      out.push({
        id: `weekly-due-${med.id}-${today}`, severity: "attention", kind: "weekly_med_due",
        title: `${med.name} tomorrow`,
        body: "Weekly dose due — the injection map suggests a rested site.",
        href: "/injections"
      });
    } else if (d >= 7) {
      out.push({
        id: `weekly-overdue-${med.id}-${today}`, severity: "attention", kind: "weekly_med_due",
        title: `${med.name} due — last dose ${d} days ago`,
        body: "If you've taken it, log it to reset the clock.",
        href: "/meds"
      });
    }
  }

  /* ── 6. Finite course (antibiotics) finishing ───────────────────────── */
  for (const med of db.meds) {
    if (!med.courseEndsAt) continue;
    const left = Math.ceil((new Date(med.courseEndsAt).getTime() - Date.now()) / 86400000);
    if (left <= 0) {
      out.push({
        id: `course-done-${med.id}`, severity: "positive", kind: "course_complete",
        title: `${med.name} course complete`,
        body: "Finished as planned — it can come off the daily list.",
        href: "/meds"
      });
    } else if (left <= 2) {
      out.push({
        id: `course-ending-${med.id}-${today}`, severity: "info", kind: "course_ending",
        title: `${med.name}: ${left} day${left > 1 ? "s" : ""} left`,
        body: "Courses work best finished completely, even when you feel fine.",
        href: "/meds"
      });
    }
  }

  /* ── 6a2. Safety patterns — calm, review-oriented, never diagnostic ─── */
  {
    const wk = readingsSince(db, 7);
    const lows7 = wk.filter(r => r.mmol < db.settings.targetLow);
    if (lows7.length >= 3) {
      out.push({ id: `hypo-pattern-${today}`, severity: "attention", kind: "hypo_pattern",
        title: `${lows7.length} lows this week — a pattern worth showing your team`,
        body: "Patterns like this are exactly what your care team wants to see early. The Safety Plan has everyone's numbers, and the low-glucose guide is ready when you need it.",
        href: "/safety" });
    }
    const highs3 = readingsSince(db, 3).filter(r => r.mmol > db.settings.targetHigh);
    const total3 = readingsSince(db, 3).length;
    if (total3 >= 6 && highs3.length / total3 >= 0.6) {
      out.push({ id: `hyper-pattern-${today}`, severity: "info", kind: "hyper_pattern",
        title: "Readings running high the last few days",
        body: "Often there's a simple story — food, stress, healing. Water and an extra check help today; a few more days like this is worth a call to your GP.",
        href: "/safety/hyper" });
    }
    // Multiple missed medications: expected insulin slots vs logged, 3 days.
    const slots3 = db.meds.filter(m => m.isInsulin && Array.isArray(m.schedule))
      .reduce((a, m) => a + (m.schedule as string[]).length, 0) * 3;
    const logged3 = db.doses.filter(x => new Date(x.takenAt).getTime() > Date.now() - 3 * 86400000).length;
    if (slots3 >= 6 && logged3 / slots3 < 0.5) {
      out.push({ id: `missed-pattern-${today}`, severity: "info", kind: "missed_medication",
        title: "Several doses unlogged over the last few days",
        body: "If they were taken, a quick backfill keeps the record honest. If routines have wobbled — recovery weeks do that — your diabetes educator is a good, judgement-free call.",
        href: "/safety/meds" });
    }
  }

  /* ── 6b. Medication inventory: expired, out, running low ────────────── */
  for (const med of db.meds) {
    const stock = stockOf(med, db);
    if (!stock) continue;
    if (stock.status === "expired") {
      out.push({
        id: `expired-${med.id}`, severity: "attention", kind: "med_expired",
        title: `${med.name} has passed its expiry date`,
        body: "Best not to use it — the pharmacy can swap it for a fresh one.",
        href: "/meds/inventory"
      });
    } else if (stock.status === "out" || stock.status === "urgent") {
      out.push({
        id: `stock-urgent-${med.id}-${today}`, severity: "attention", kind: "stock_urgent",
        title: stock.status === "out" ? `${med.name} — supply run out` : `${med.name} — about ${stock.daysLeft} day${stock.daysLeft === 1 ? "" : "s"} left`,
        body: "Worth ringing the pharmacy today.",
        href: "/meds/inventory"
      });
    } else if (stock.status === "low") {
      out.push({
        id: `stock-low-${med.id}-${today}`, severity: "info", kind: "stock_low",
        title: `${med.name} running low — about ${stock.daysLeft} days left`,
        body: `Refill sometime this week keeps it comfortable.${stock.usageIsEstimate ? " (Estimated from your schedule.)" : ""}`,
        href: "/meds/inventory"
      });
    }
  }

  /* ── 7. Appointments within 7 days ──────────────────────────────────── */
  for (const a of db.appts) {
    const inDays = Math.ceil((new Date(a.at).getTime() - Date.now()) / 86400000);
    if (inDays >= 0 && inDays <= 7) {
      out.push({
        id: `appt-${a.id}-${today}`, severity: "info", kind: "appointment",
        title: inDays === 0 ? `${a.doctor} today` : `${a.doctor} in ${inDays} day${inDays > 1 ? "s" : ""}`,
        body: "A Doctor Summary takes two taps and makes the visit count.",
        href: "/reports/doctor"
      });
    }
  }

  /* ── 8–10. Screenings: blood test, eyes, feet ───────────────────────── */
  const screeningCopy = {
    hba1cAt:    { kind: "blood_test", title: "HbA1c due",     body: "Lab HbA1c anchors the estimates in this app.", href: "/reports" },
    eyeCheckAt: { kind: "eye_check",  title: "Eye check due", body: "Annual retinal screening — book when convenient.", href: "/calendar" },
    footCheckAt:{ kind: "foot_check", title: "Foot check due", body: "A periodic foot review catches small things early.", href: "/calendar" }
  } as const;
  const screeningKeys = Object.keys(SCREENING_DUE_DAYS) as (keyof typeof SCREENING_DUE_DAYS)[];
  for (const key of screeningKeys) {
    const last = db.screenings?.[key];
    if (!last) continue;
    const overdueBy = daysSince(last) - SCREENING_DUE_DAYS[key];
    if (overdueBy >= -14) {   // surfaces from two weeks before due, stays until done
      const c = screeningCopy[key];
      out.push({
        id: `screen-${key}-${today}`, severity: "info", kind: c.kind,
        title: overdueBy < 0 ? `${c.title} in ${-overdueBy} days` : c.title,
        body: `Last done ${daysSince(last)} days ago. ${c.body}`,
        href: c.href
      });
    }
  }

  /* ── 11. Improvements — say so when the data got better ─────────────── */
  for (const d of weekOverWeek(db)) {
    const improved = d.goodWhen === "up" ? d.delta > 0 : d.delta < 0;
    const meaningful = Math.abs(d.delta) >= (d.label === "Time in your zone" ? 5 : d.label === "Low readings" ? 1 : 0.5);
    if (improved && meaningful && d.prev !== 0) {
      out.push({
        id: `improve-${d.label.replace(/\s/g, "-")}-${today}`, severity: "positive", kind: "improvement",
        title: `${d.label}: ${d.delta > 0 ? "+" : ""}${d.delta}${d.unit} vs last week`,
        body: "Whatever changed this week — it's working.",
        href: "/insights"
      });
    }
  }
  const wt = weightTrend(db);
  if (wt.kgPerWeek !== null && wt.kgPerWeek <= -0.2) {
    out.push({
      id: `improve-weight-${today}`, severity: "positive", kind: "improvement",
      title: `Weight trending ${Math.abs(wt.kgPerWeek)} kg/week down`,
      body: "Steady and sustainable — the best kind of trend.",
      href: "/weight"
    });
  }
  const mc = medicationCompliance(db);
  if (mc.pct >= 90 && mc.expected > 0) {
    out.push({
      id: `improve-compliance-${today}`, severity: "positive", kind: "improvement",
      title: `${mc.pct}% of doses logged this week`,
      body: "A complete record is what makes every other number here trustworthy.",
      href: "/insights"
    });
  }

  /* Stable ordering: urgent first, then attention, info, positive. */
  const rank: Record<Severity, number> = { urgent: 0, attention: 1, info: 2, positive: 3 };
  return out.sort((a, b) => rank[a.severity] - rank[b.severity]);
}

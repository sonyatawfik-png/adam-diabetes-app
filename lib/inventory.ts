/**
 * Medication inventory — pure computation, same doctrine as lib/intelligence:
 * DB in, numbers out, nothing stored that can drift.
 *
 * Usage sources, honestly ranked:
 *  • Insulin: ACTUAL usage — summed from the doses Adam logs (by brand).
 *  • Weekly meds (Ozempic): one dose per elapsed week since refill.
 *  • Tablets: ESTIMATED from the schedule (tablet takes aren't logged
 *    individually) — every screen that shows it says "estimated".
 */
import type { DB, Med } from "@/lib/store";

export type StockStatus = "ok" | "low" | "urgent" | "out" | "expired";
export interface Stock {
  current: number;           // units on hand, floored at 0
  startQty: number;
  unitLabel: string;
  perDay: number;            // usage rate (units/day)
  usageIsEstimate: boolean;  // tablets/weekly = true; insulin = false
  daysLeft: number | null;   // null when usage rate is 0
  depletionDate: string | null;
  status: StockStatus;
  pct: number;               // current/startQty for the stock bar
}

const DAY = 86400000;

/** Units used per day for this medication. */
export function usagePerDay(med: Med, db: DB): { perDay: number; estimate: boolean } {
  if (med.isInsulin) {
    // Real data: average this brand's logged units over the last 14 days.
    const cutoff = Date.now() - 14 * DAY;
    const total = db.doses
      .filter(d => d.brand === med.name && new Date(d.takenAt).getTime() >= cutoff)
      .reduce((a, b) => a + b.units, 0);
    return { perDay: total / 14, estimate: false };
  }
  if (med.schedule === "weekly") return { perDay: 1 / 7, estimate: true };
  return { perDay: (med.schedule as string[]).length, estimate: true };
}

/** Units consumed since the current supply started. */
function usedSinceRefill(med: Med, db: DB): number {
  const inv = med.inventory!;
  const since = new Date(inv.refilledAt).getTime();
  if (med.isInsulin) {
    return db.doses
      .filter(d => d.brand === med.name && new Date(d.takenAt).getTime() >= since)
      .reduce((a, b) => a + b.units, 0);
  }
  const daysElapsed = Math.max(0, (Date.now() - since) / DAY);
  if (med.schedule === "weekly") return Math.floor(daysElapsed / 7);
  return Math.floor(daysElapsed) * (med.schedule as string[]).length;
}

/** The full stock picture for one medication. Null if it has no inventory. */
export function stockOf(med: Med, db: DB): Stock | null {
  const inv = med.inventory;
  if (!inv) return null;
  const { perDay, estimate } = usagePerDay(med, db);
  const current = Math.max(0, +(inv.startQty - usedSinceRefill(med, db)).toFixed(1));
  const daysLeft = perDay > 0 ? Math.floor(current / perDay) : null;
  const expired = Boolean(inv.expiryDate && new Date(inv.expiryDate) < new Date());
  const status: StockStatus =
    expired ? "expired"
    : current <= 0 ? "out"
    : daysLeft !== null && daysLeft <= 3 ? "urgent"
    : daysLeft !== null && daysLeft <= inv.refillThresholdDays ? "low"
    : "ok";
  return {
    current, startQty: inv.startQty, unitLabel: inv.unitLabel,
    perDay: +perDay.toFixed(2), usageIsEstimate: estimate,
    daysLeft,
    depletionDate: daysLeft !== null ? new Date(Date.now() + daysLeft * DAY).toISOString() : null,
    status,
    pct: Math.max(0, Math.min(100, Math.round((current / inv.startQty) * 100)))
  };
}

/**
 * Days of supply remaining — the one number the alerts and reminder rules
 * share. Falls back to the legacy static refillDays for meds without
 * inventory, so nothing that existed before this feature changes behaviour.
 */
export function daysOfSupply(med: Med, db: DB): number {
  const s = stockOf(med, db);
  return s?.daysLeft ?? med.refillDays;
}

/** Projected usage and cost over a window (30 = monthly, 365 = annual). */
export function projectedUsage(med: Med, db: DB, days: number): { qty: number; refills: number; cost: number | null } {
  const inv = med.inventory;
  const { perDay } = usagePerDay(med, db);
  const qty = +(perDay * days).toFixed(0);
  if (!inv || inv.startQty <= 0) return { qty, refills: 0, cost: null };
  const refills = Math.ceil(qty / inv.startQty);
  return { qty, refills, cost: inv.costPerRefill != null ? +(refills * inv.costPerRefill).toFixed(2) : null };
}

/** Fleet-wide summary for the dashboard card and the inventory header. */
export function inventoryHealth(db: DB) {
  const tracked = db.meds.filter(m => m.inventory).map(m => ({ med: m, stock: stockOf(m, db)! }));
  const counts = { ok: 0, low: 0, urgent: 0, expired: 0 };
  for (const t of tracked) {
    if (t.stock.status === "expired") counts.expired++;
    else if (t.stock.status === "urgent" || t.stock.status === "out") counts.urgent++;
    else if (t.stock.status === "low") counts.low++;
    else counts.ok++;
  }
  const nextRefill = tracked
    .filter(t => t.stock.daysLeft !== null && t.stock.status !== "expired")
    .sort((a, b) => (a.stock.daysLeft! - b.stock.daysLeft!))[0] ?? null;
  return { tracked, counts, nextRefill };
}

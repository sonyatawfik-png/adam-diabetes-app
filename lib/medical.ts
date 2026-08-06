/* ── Clinical math. Canonical unit: mmol/L. Display conversion only. ── */
export type Range = "low" | "in" | "high";
export const MMOL_TO_MGDL = 18.016;

export function toDisplay(mmol: number, unit: "mmol" | "mgdl"): string {
  return unit === "mmol" ? mmol.toFixed(1) : Math.round(mmol * MMOL_TO_MGDL).toString();
}
export function unitLabel(unit: "mmol" | "mgdl") { return unit === "mmol" ? "mmol/L" : "mg/dL"; }
export function fromInput(value: number, unit: "mmol" | "mgdl"): number {
  return unit === "mmol" ? value : value / MMOL_TO_MGDL;
}

export function classify(mmol: number, low: number, high: number): Range {
  if (mmol < low) return "low";
  if (mmol > high) return "high";
  return "in";
}
export const rangeText: Record<Range, string> = { low: "LOW", in: "IN RANGE", high: "HIGH" };
export const rangeToken: Record<Range, string> = { low: "low", in: "inrange", high: "high" };

/** Glucose Management Indicator (%) from mean glucose in mmol/L (ADA formula). */
export function gmi(meanMmol: number): number {
  return 3.31 + 0.02392 * meanMmol * MMOL_TO_MGDL;
}
export function timeInRange(values: number[], low: number, high: number) {
  if (!values.length) return { below: 0, inRange: 0, above: 0 };
  const below = values.filter(v => v < low).length;
  const above = values.filter(v => v > high).length;
  const n = values.length;
  return {
    below: Math.round((below / n) * 100),
    above: Math.round((above / n) * 100),
    inRange: Math.round(((n - below - above) / n) * 100)
  };
}
export function mean(values: number[]) { return values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0; }

/* Plausibility bounds — same truth as the DB CHECK constraints */
export const BOUNDS = {
  glucoseMmol: { min: 1.1, max: 33.3 },
  weightKg: { min: 20, max: 300 },
  systolic: { min: 60, max: 260 },
  diastolic: { min: 30, max: 160 },
  pulse: { min: 25, max: 250 },
  carbsG: { min: 0, max: 500 },
  insulinUnits: { min: 0.5, max: 100 }
};

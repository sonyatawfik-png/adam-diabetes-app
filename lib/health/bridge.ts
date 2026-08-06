/**
 * The bridge layer — every way health data can physically reach the app.
 *
 * 1. NATIVE BRIDGE (future wrapper): a Capacitor/WebView shell injects
 *    `window.GlucoTrackHealth` implementing the protocol below and backs it
 *    with real HealthKit / Health Connect calls. The web app detects it and
 *    the whole consent/queue/conflict machinery lights up unchanged.
 *
 *    Protocol (documented here because THIS is the wrapper's contract):
 *      requestPermissions(types: string[]): Promise<Record<string, boolean>>
 *      read(type: string, sinceISO: string): Promise<HealthSample[]>
 *      write(type: string, payload: object): Promise<boolean>
 *      platform: "healthkit" | "healthconnect"
 *
 * 2. FILE BRIDGE (works today): Apple Health's export.xml. Health app →
 *    profile picture → Export All Health Data → unzip → import here. Records
 *    are parsed line-wise (the file can be enormous; no DOM is built).
 */
import type { HealthSample, HealthType } from "./types";

/* ── native bridge detection ─────────────────────────────────────────── */
export interface NativeHealthBridge {
  platform: "healthkit" | "healthconnect";
  requestPermissions: (types: string[]) => Promise<Record<string, boolean>>;
  read: (type: string, sinceISO: string) => Promise<HealthSample[]>;
  write: (type: string, payload: Record<string, unknown>) => Promise<boolean>;
}
export function nativeBridge(): NativeHealthBridge | null {
  if (typeof window === "undefined") return null;
  return (window as any).GlucoTrackHealth ?? null;
}
export const bridgeStatus = (): { kind: "native"; platform: string } | { kind: "file" } =>
  nativeBridge() ? { kind: "native", platform: nativeBridge()!.platform } : { kind: "file" };

/* ── Apple Health export.xml parsing (line-wise, memory-sane) ────────── */

/** HealthKit identifiers → our types (+ value transforms to our units). */
const HK_MAP: Record<string, { type: HealthType; toValue: (v: number, unit: string) => number | null }> = {
  HKQuantityTypeIdentifierBodyMass: {
    type: "weight", toValue: (v, u) => u === "lb" ? +(v * 0.4536).toFixed(1) : +v.toFixed(1)
  },
  HKQuantityTypeIdentifierStepCount: { type: "steps", toValue: v => Math.round(v) },
  HKQuantityTypeIdentifierHeartRate: { type: "heart_rate", toValue: v => Math.round(v) },
  HKQuantityTypeIdentifierActiveEnergyBurned: { type: "calories", toValue: v => Math.round(v) },
  HKQuantityTypeIdentifierBloodPressureSystolic: { type: "blood_pressure", toValue: v => Math.round(v) },
  HKQuantityTypeIdentifierBloodPressureDiastolic: { type: "blood_pressure", toValue: v => Math.round(v) },
  HKCategoryTypeIdentifierSleepAnalysis: { type: "sleep", toValue: () => null }  // duration computed from dates
};

const ATTR = (line: string, name: string): string | null => {
  const m = line.match(new RegExp(`${name}="([^"]*)"`));
  return m ? m[1] : null;
};

/**
 * Parse export.xml into samples for the ENABLED types only — consent is
 * enforced at parse time, not just display time. Steps/calories/heart-rate
 * are aggregated per day (raw Apple data is thousands of tiny slivers);
 * systolic/diastolic pairs are re-joined by timestamp.
 */
export function parseAppleHealthXml(xml: string, enabled: Set<HealthType>): HealthSample[] {
  const out: HealthSample[] = [];
  const daily = new Map<string, number>();                    // "type|date" → sum
  const bpHalf = new Map<string, { sys?: number; dia?: number }>();
  let scanned = 0;

  for (const line of xml.split("\n")) {
    if (!line.includes("<Record ")) continue;
    if (++scanned > 200_000) break;                            // sanity ceiling
    const hkType = ATTR(line, "type"); if (!hkType) continue;
    const map = HK_MAP[hkType]; if (!map || !enabled.has(map.type)) continue;
    const start = ATTR(line, "startDate"); if (!start) continue;
    const at = new Date(start);
    if (Number.isNaN(at.getTime())) continue;

    if (map.type === "sleep") {
      const end = ATTR(line, "endDate");
      const val = ATTR(line, "value") ?? "";
      if (!end || !val.toLowerCase().includes("asleep")) continue;
      const hours = (new Date(end).getTime() - at.getTime()) / 3_600_000;
      const key = `sleep|${start.slice(0, 10)}`;
      daily.set(key, +((daily.get(key) ?? 0) + hours).toFixed(1));
      continue;
    }

    const rawVal = parseFloat(ATTR(line, "value") ?? "");
    if (Number.isNaN(rawVal)) continue;
    const v = map.toValue(rawVal, ATTR(line, "unit") ?? "");
    if (v === null) continue;

    if (map.type === "blood_pressure") {
      const key = start;                                       // pair halves by exact timestamp
      const pair = bpHalf.get(key) ?? {};
      if (hkType.endsWith("Systolic")) pair.sys = v; else pair.dia = v;
      bpHalf.set(key, pair);
      continue;
    }
    if (map.type === "steps" || map.type === "calories" || map.type === "heart_rate") {
      const key = `${map.type}|${start.slice(0, 10)}`;
      if (map.type === "heart_rate") {
        // daily resting-ish summary: keep the day's MINIMUM sample
        daily.set(key, Math.min(daily.get(key) ?? Infinity, v));
      } else {
        daily.set(key, (daily.get(key) ?? 0) + v);
      }
      continue;
    }
    out.push({ type: map.type, at: at.toISOString(), value: v, origin: "Apple Health export" });
  }

  for (const [key, value] of daily) {
    const [type, date] = key.split("|");
    out.push({ type: type as HealthType, at: `${date}T12:00:00.000Z`,
      value: +value.toFixed(1), origin: "Apple Health export" });
  }
  for (const [ts, pair] of bpHalf) {
    if (pair.sys && pair.dia) out.push({ type: "blood_pressure", at: new Date(ts).toISOString(),
      value: pair.sys, value2: pair.dia, origin: "Apple Health export" });
  }
  return out.sort((a, b) => b.at.localeCompare(a.at));
}

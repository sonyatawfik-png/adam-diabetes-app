/**
 * Health platform integration — the data-type registry.
 *
 * Ground truth this layer is built on: Apple HealthKit and Google Health
 * Connect are NATIVE APIs — no browser can call them. So the architecture
 * is a bridge abstraction:
 *   • today: file-based bridge (Apple Health export import) — works now
 *   • later: a native wrapper (Capacitor/WebView shell) implements the
 *     window bridge protocol in bridge.ts and the SAME consent, queue and
 *     conflict machinery drives real HealthKit / Health Connect calls.
 *
 * Every type carries its direction and a plain-language permission
 * explanation — consent is per type, revocable, and default OFF.
 */

export type HealthType =
  | "weight" | "blood_pressure" | "exercise"
  | "steps" | "heart_rate" | "sleep" | "calories" | "walking";

export type Direction = "read" | "write" | "both";

export interface HealthTypeMeta {
  label: string;
  /** Which way data may flow when enabled. */
  direction: Direction;
  /** The honest permission sentence the user reads before enabling. */
  explain: string;
  /** App-side store collection it maps to (native samples land here too). */
  unit: string;
}

export const HEALTH_TYPES: Record<HealthType, HealthTypeMeta> = {
  weight: {
    label: "Weight", direction: "both", unit: "kg",
    explain: "Reads weigh-ins from your phone's health app, and can write the ones you log here back to it. Same number, one place."
  },
  blood_pressure: {
    label: "Blood pressure", direction: "both", unit: "mmHg",
    explain: "Shares BP readings both ways, so your GP sees one consistent record wherever it was logged."
  },
  exercise: {
    label: "Exercise sessions", direction: "both", unit: "min",
    explain: "Workouts recorded on your phone or watch appear here; sessions you log here can be written back."
  },
  walking: {
    label: "Walking", direction: "read", unit: "min",
    explain: "Reads walks your phone detected — activity matters for glucose, and walks count."
  },
  steps: {
    label: "Steps", direction: "read", unit: "steps",
    explain: "Reads daily step counts. The app only ever shows them alongside your glucose — it never judges them."
  },
  heart_rate: {
    label: "Heart rate", direction: "read", unit: "bpm",
    explain: "Reads heart-rate samples from your watch or phone. Useful context for your care team, nothing more."
  },
  sleep: {
    label: "Sleep", direction: "read", unit: "h",
    explain: "Reads how long you slept. Poor nights often explain odd morning numbers — that's the only use made of it."
  },
  calories: {
    label: "Energy burned", direction: "read", unit: "kcal",
    explain: "Reads active-energy estimates from your phone. Estimates only, and treated as such."
  }
};

/** One incoming sample from any bridge, pre-verification. */
export interface HealthSample {
  type: HealthType;
  at: string;              // ISO
  value: number;           // primary value in the type's unit
  value2?: number;         // diastolic, for blood_pressure
  origin: string;          // e.g. "Apple Health export", "Health Connect"
}

/** A conflict: the platform and the app disagree about the same moment. */
export interface HealthConflict {
  id: string;
  type: HealthType;
  incoming: HealthSample;
  existingLabel: string;   // human description of what the app already has
  existingValue: string;
}

/** One outbound write waiting for a bridge (queued while offline/unwrapped). */
export interface HealthOutbound {
  id: string;
  type: HealthType;
  at: string;
  payload: Record<string, number | string>;
  queuedAt: string;
}

/** Per-type consent. Everything defaults OFF — consent is opt-in, always. */
export interface HealthPrefs {
  enabled: Partial<Record<HealthType, boolean>>;
  /** Master switch — off means no bridge is ever invoked. */
  master: boolean;
}
export const defaultHealthPrefs = (): HealthPrefs => ({ master: false, enabled: {} });

"use client";
/* ─────────────────────────────────────────────────────────────────────
   Local-first data layer (frontend build).
   IndexedDB/Dexie + Supabase sync plug in behind this exact interface;
   for now the store is localStorage-backed with seeded demo data so the
   whole UI runs standalone. Every mutation goes through mutate() —
   the one write path, mirroring the repository pattern in the spec.
   ──────────────────────────────────────────────────────────────────── */
import { useSyncExternalStore } from "react";

export type Slot = "morning" | "lunch" | "dinner" | "bedtime";
export type Context = "fasting" | "pre_meal" | "post_meal" | "bedtime" | "other";
/** One platform-health sample (steps, sleep, heart rate, calories). */
export interface Sample { id: string; type: "steps" | "heart_rate" | "sleep" | "calories" | "walking"; at: string; value: number; origin?: string; }

export interface Reading {
  id: string; takenAt: string; mmol: number; context: Context; note?: string;
  /** Where this number came from. Absent = manual (the original default). */
  source?: "manual" | "meter" | "cgm" | "lab";
  /** Human provenance: device or file name, e.g. "Contour Next One". */
  sourceLabel?: string;
  /** Ties the reading to its import batch in the history. */
  importBatchId?: string;
}
export interface Dose { id: string; takenAt: string; kind: "basal" | "bolus"; brand: string; units: number; site?: string; }
export interface Meal { id: string; eatenAt: string; mealType: string; carbsG: number; description?: string; }
export interface WeightEntry { id: string; at: string; kg: number; note?: string; }
export interface BpEntry { id: string; at: string; sys: number; dia: number; pulse?: number; }
export interface WaterEntry { id: string; at: string; ml: number; }
export interface ExerciseEntry { id: string; at: string; type: string; minutes: number; intensity: "light" | "moderate" | "vigorous"; }
/** One refill event — the unit of refill history. */
export interface RefillEvent { at: string; qty: number; cost?: number; batch?: string; expiry?: string; }
/**
 * Inventory facts for a medication. Stock is NEVER stored — it's computed
 * live from startQty minus usage since refilledAt (lib/inventory.ts), so the
 * number on screen can't drift from the doses actually logged.
 */
export interface MedInventory {
  startQty: number;            // units on hand at the last refill
  unitLabel: string;           // "units" | "tablets" | "doses" | "pens"
  refilledAt: string;          // when the current supply started
  refillThresholdDays: number; // warn when estimated days-left ≤ this
  expiryDate?: string;
  batchNumber?: string;
  pharmacy?: string;
  prescriber?: string;
  costPerRefill?: number;      // in dollars, for usage-cost projections
  refills: RefillEvent[];      // history, newest last
}
export interface Med {
  id: string; name: string; strength: string; isInsulin: boolean;
  schedule: Slot[] | "weekly"; refillDays: number;
  /** Finite course (e.g. antibiotics): ISO date the course ends. */
  courseEndsAt?: string;
  /** Weekly meds (Ozempic): when the last dose was taken — next due = +7 days. */
  lastTakenAt?: string;
  /** Optional stock tracking — meds without it behave exactly as before. */
  inventory?: MedInventory;
}
/** One reminder rule's user preferences. */
export interface RulePref { on: boolean; time?: string; day?: number; hoursBefore?: number; daysBefore?: number; }
/** The whole notification policy — every rule, quiet hours, snoozing. */
export interface NotifPrefs {
  /** Master switch. Off = in-app centre only, no system notifications. */
  enabled: boolean;
  /** Custom check-in times — the schedule is Adam's, not the app's. */
  checkTimes: { morning: string; lunch: string; dinner: string; bedtime: string };
  /** Repeat unanswered reminders: nudge again after N minutes, up to max. */
  repeat: { on: boolean; afterMinutes: number; max: number };
  /** Quiet hours window (may wrap midnight). Emergencies bypass it. */
  quiet: { on: boolean; start: string; end: string };
  /** Snooze length offered on every reminder. */
  snoozeMinutes: 15 | 30 | 60;
  /** ruleKey → ISO timestamp until which that rule stays silent. */
  snoozedUntil: Record<string, string>;
  rules: {
    insulin_morning: RulePref;   // fixed-time daily
    insulin_evening: RulePref;   // fixed-time daily
    ozempic_weekly: RulePref;    // weekly, day 0–6 (Sun–Sat)
    meds: RulePref;              // tablet slots from schedules
    glucose_checks: RulePref;    // the four daily check-ins
    appointments: RulePref;      // hoursBefore
    blood_tests: RulePref;       // screenings due
    refills: RulePref;           // daysBefore
    missed_meds: RulePref;       // alert: slot passed, nothing logged
    repeated_highs: RulePref;    // alert: pattern detected
    low_glucose: RulePref;       // EMERGENCY — always bypasses quiet hours
  };
}

/** One laboratory result — HbA1c, lipids, kidney markers, etc. */
export interface LabResult {
  id: string; at: string;
  test: "hba1c" | "cholesterol" | "ldl" | "hdl" | "triglycerides" | "egfr" | "acr";
  value: number; unit: string;
  /** Reference range for flagging (either bound optional). */
  refLow?: number; refHigh?: number;
}
/**
 * The personalised safety plan — who to call, where to go, what helpers
 * must know. Written by Adam, editable any time, stored on-device (and
 * mirrored to the server so trusted family can see it in an emergency).
 */
export interface SafetyPlan {
  hospital: { name: string; phone: string };
  pharmacy: { name: string; phone: string };
  supportPerson: string;      // who Adam wants beside him — "Sarah"
  allergies: string;          // "None known" until told otherwise
  conditions: string;
  bloodType: string;          // optional — blank is fine
  vaccinations: string;       // free text: "Flu Apr 2026, COVID booster Jan 2026"
  instructions: string;       // Adam's own words to whoever is helping
}

/** Last-done dates for periodic clinical screenings the app nudges about. */
export interface Screenings { hba1cAt: string; eyeCheckAt: string; footCheckAt: string; }
export interface Notif { id: string; at: string; kind: string; title: string; body: string; href: string; read: boolean; }
export interface Appointment { id: string; at: string; doctor: string; purpose: string; }
export interface Settings {
  name: string; unit: "mmol" | "mgdl"; theme: "system" | "dark" | "light";
  targetLow: number; targetHigh: number; waterGoalMl: number; exerciseGoalMin: number; weightTargetKg: number;
  /** Height in cm — used for BMI. */
  heightCm: number;
  /** Notification policy — rules, quiet hours, snoozing. */
  notifPrefs: NotifPrefs;
  /** Accessibility switches — applied as root classes before paint. */
  a11y: { largeText: boolean; colorBlind: boolean; highContrast?: boolean };
  /** Show the assistant's observation card on the dashboard. */
  assistantOnDashboard?: boolean;
  /** Care team — shared by the profile emergency card and every report. */
  careTeam: { name: string; role: string; phone: string }[];
  /** Emergency contacts — family first, in call-priority order. */
  emergencyContacts: { name: string; relation: string; phone: string }[];
}
/** One queued write: a local row waiting to be pushed to Supabase. */
export interface OutboxEntry {
  id: string;              // outbox entry id (not the row id)
  collection: Collection;  // which local collection the row lives in
  rowId: string;           // the row's own id (uuid on the server too)
  cu: string;              // client_updated_at — when this device wrote it
  tries: number;           // failed push attempts (for backoff + surfacing)
}
export type Collection = "readings" | "doses" | "meals" | "weights" | "bps" | "water" | "exercise" | "notifs" | "samples";

export interface DB {
  readings: Reading[]; doses: Dose[]; meals: Meal[]; weights: WeightEntry[]; bps: BpEntry[];
  water: WaterEntry[]; exercise: ExerciseEntry[]; meds: Med[]; notifs: Notif[]; appts: Appointment[];
  checksDone: Record<string, Slot[]>; settings: Settings; screenings: Screenings; labs: LabResult[]; safetyPlan: SafetyPlan;
  /** Achievement ids the user has already been congratulated for. */
  achievementsSeen: string[];
  /** Last app version whose release notes were shown. */
  lastSeenVersion: string;
  /** Whether the first-open welcome card has been dismissed. */
  welcomeSeen: boolean;
  /** Patient-written notes per report type — printed with the report. */
  reportNotes: Record<string, string>;
  /** Import history — one record per meter/CSV/photo import (sync history). */
  imports: import("@/lib/meters/types").ImportRecord[];
  /** Platform-health samples (steps, sleep, HR, calories) — synced. */
  samples: Sample[];
  /** Per-type health-sharing consent. Everything defaults OFF. */
  healthPrefs: import("@/lib/health/types").HealthPrefs;
  /** Conflicts awaiting the user's decision — never auto-resolved. */
  healthConflicts: import("@/lib/health/types").HealthConflict[];
  /** Outbound writes queued for a native bridge (offline-safe). */
  healthQueue: import("@/lib/health/types").HealthOutbound[];
  /** Writes awaiting upload. Survives restarts — that's the offline story. */
  outbox: OutboxEntry[];
  /** Per-table pull watermarks: server updated_at high-water mark we've seen. */
  sync: { watermarks: Record<string, string>; lastSyncAt: string | null };
}

const KEY = "glucotrack-db-v1";
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

function at(daysAgo: number, hour: number, min = 0) {
  const d = new Date(); d.setDate(d.getDate() - daysAgo); d.setHours(hour, min, 0, 0);
  return d.toISOString();
}
/* Deterministic-ish plausible demo history: 14 days of a real week. */
function seed(): DB {
  const readings: Reading[] = []; const doses: Dose[] = []; const meals: Meal[] = [];
  const sites = ["abdomen_ul", "abdomen_ur", "thigh_l", "thigh_r", "abdomen_ll", "abdomen_lr"];
  for (let d = 13; d >= 1; d--) {
    const wob = Math.sin(d * 1.7);
    readings.push({ id: uid(), takenAt: at(d, 7, 30), mmol: +(6.1 + wob * 0.6 + (d % 5 === 0 ? 2.4 : 0)).toFixed(1), context: "fasting" });
    readings.push({ id: uid(), takenAt: at(d, 12, 25), mmol: +(6.8 + wob * 0.8).toFixed(1), context: "pre_meal" });
    readings.push({ id: uid(), takenAt: at(d, 18, 40), mmol: +(7.4 + wob * 1.1 + (d % 4 === 0 ? 3.1 : 0)).toFixed(1), context: "pre_meal" });
    readings.push({ id: uid(), takenAt: at(d, 22, 10), mmol: +(7.0 + wob * 0.7 - (d === 6 ? 3.4 : 0)).toFixed(1), context: "bedtime" });
    doses.push({ id: uid(), takenAt: at(d, 7, 35), kind: "bolus", brand: "NovoRapid", units: 6, site: sites[d % sites.length] });
    doses.push({ id: uid(), takenAt: at(d, 18, 45), kind: "bolus", brand: "NovoRapid", units: 8, site: sites[(d + 3) % sites.length] });
    doses.push({ id: uid(), takenAt: at(d, 22, 15), kind: "basal", brand: "Lantus", units: 18 });
    meals.push({ id: uid(), eatenAt: at(d, 7, 40), mealType: "breakfast", carbsG: 42, description: "Porridge + berries" });
    meals.push({ id: uid(), eatenAt: at(d, 12, 30), mealType: "lunch", carbsG: 55, description: "Chicken wrap" });
    meals.push({ id: uid(), eatenAt: at(d, 18, 50), mealType: "dinner", carbsG: 62, description: "Salmon, rice, greens" });
  }
  readings.push({ id: uid(), takenAt: at(0, 7, 28), mmol: 6.3, context: "fasting" });
  doses.push({ id: uid(), takenAt: at(0, 7, 32), kind: "bolus", brand: "NovoRapid", units: 6, site: "thigh_l" });
  meals.push({ id: uid(), eatenAt: at(0, 7, 36), mealType: "breakfast", carbsG: 40, description: "Porridge + berries" });

  const weights: WeightEntry[] = Array.from({ length: 10 }, (_, i) => ({
    id: uid(), at: at(27 - i * 3, 7, 15), kg: +(87.8 - i * 0.35).toFixed(1)
  }));
  const bps: BpEntry[] = Array.from({ length: 8 }, (_, i) => ({
    id: uid(), at: at(14 - i * 2, 8, 5), sys: 128 - (i % 3) * 3, dia: 82 - (i % 3) * 2, pulse: 72 + (i % 4)
  }));
  const today = new Date().toISOString().slice(0, 10);
  return {
    readings, doses, meals, weights, bps,
    water: [{ id: uid(), at: at(0, 8, 0), ml: 500 }, { id: uid(), at: at(0, 10, 30), ml: 250 }],
    exercise: [
      { id: uid(), at: at(1, 17, 0), type: "Walk", minutes: 35, intensity: "moderate" },
      { id: uid(), at: at(3, 18, 0), type: "Gym", minutes: 45, intensity: "vigorous" },
      { id: uid(), at: at(5, 7, 0), type: "Cycle", minutes: 30, intensity: "moderate" }
    ],
    meds: [
      { id: uid(), name: "NovoRapid", strength: "100 IU/mL", isInsulin: true, schedule: ["morning", "lunch", "dinner"], refillDays: 12,
        inventory: { startQty: 900, unitLabel: "units", refilledAt: at(20, 9, 0), refillThresholdDays: 10,
          expiryDate: at(-300, 0, 0), batchNumber: "NR4471B", pharmacy: "TerryWhite Chemmart", prescriber: "Dr Chen",
          costPerRefill: 41.30, refills: [{ at: at(48, 9, 0), qty: 900, cost: 41.30 }, { at: at(20, 9, 0), qty: 900, cost: 41.30, batch: "NR4471B" }] } },
      { id: uid(), name: "Lantus", strength: "100 IU/mL", isInsulin: true, schedule: ["bedtime"], refillDays: 18,
        inventory: { startQty: 450, unitLabel: "units", refilledAt: at(8, 9, 0), refillThresholdDays: 7,
          expiryDate: at(-420, 0, 0), batchNumber: "LT8823A", pharmacy: "TerryWhite Chemmart", prescriber: "Dr Chen",
          costPerRefill: 38.90, refills: [{ at: at(8, 9, 0), qty: 450, cost: 38.90, batch: "LT8823A" }] } },
      // Weekly GLP-1: last taken 6 days ago → due tomorrow; pen nearly used up
      // (1 dose left of 4) so the low-stock warning shows too.
      { id: uid(), name: "Ozempic", strength: "1.0 mg", isInsulin: false, schedule: "weekly", refillDays: 9, lastTakenAt: at(6, 9, 0),
        inventory: { startQty: 4, unitLabel: "doses", refilledAt: at(21, 9, 0), refillThresholdDays: 10,
          expiryDate: at(-500, 0, 0), batchNumber: "OZ2231F", pharmacy: "TerryWhite Chemmart", prescriber: "Dr Chen",
          costPerRefill: 132.85, refills: [{ at: at(21, 9, 0), qty: 4, cost: 132.85, batch: "OZ2231F" }] } },
      { id: uid(), name: "Metformin", strength: "500 mg", isInsulin: false, schedule: ["morning", "dinner"], refillDays: 5,
        inventory: { startQty: 100, unitLabel: "tablets", refilledAt: at(40, 9, 0), refillThresholdDays: 14,
          expiryDate: at(-700, 0, 0), batchNumber: "MF9034C", pharmacy: "TerryWhite Chemmart", prescriber: "Dr Patel",
          costPerRefill: 12.40, refills: [{ at: at(40, 9, 0), qty: 100, cost: 12.40, batch: "MF9034C" }] } },
      // Finite course ending in 2 days (exercises "course complete" tracking).
      { id: uid(), name: "Amoxicillin", strength: "500 mg", isInsulin: false, schedule: ["morning", "dinner"], refillDays: 2,
        courseEndsAt: new Date(Date.now() + 2 * 86400000).toISOString() }
    ],
    notifs: [
      { id: uid(), at: at(0, 7, 0), kind: "check_in", title: "Morning check", body: "Your usual time — takes 20 seconds.", href: "/check/morning", read: true },
      { id: uid(), at: at(0, 9, 0), kind: "rotation", title: "Rotate injection site", body: "Left thigh is rested and recommended.", href: "/injections", read: false },
      { id: uid(), at: at(1, 9, 0), kind: "appointment", title: "Dr Chen in 5 days", body: "Endocrinology review — prepare a report.", href: "/reports/doctor", read: false },
      { id: uid(), at: at(2, 12, 0), kind: "lab_due", title: "HbA1c due soon", body: "Last result was 94 days ago.", href: "/reports", read: true }
    ],
    appts: [{ id: uid(), at: at(-5, 14, 30), doctor: "Dr Chen — Endocrinologist", purpose: "Quarterly review" }],
    checksDone: { [today]: ["morning"] },
    // Screening history: HbA1c 94 days ago (due soon at 90), eyes 11 months ago
    // (annual — due soon), feet 4 months ago (comfortably fine).
    screenings: { hba1cAt: at(94, 9, 0), eyeCheckAt: at(335, 9, 0), footCheckAt: at(120, 9, 0) },
    safetyPlan: {
      hospital: { name: "Royal Melbourne Hospital", phone: "03 9342 7000" },
      pharmacy: { name: "TerryWhite Chemmart", phone: "03 9000 0000" },
      supportPerson: "Sarah (partner)",
      allergies: "None known",
      conditions: "Type 2 diabetes · recent abdominal surgery (recovering well)",
      bloodType: "",
      vaccinations: "",
      instructions: "If I seem confused or shaky, it may be low blood sugar. Please help me have something sweet — juice or glucose tablets are in my bag — and stay with me for 15 minutes. If I don't improve or can't swallow, call 000."
    },
    achievementsSeen: [],
    lastSeenVersion: "0.0.0",
    welcomeSeen: false,
    reportNotes: {},
    imports: [],
    samples: [],
    healthPrefs: { master: false, enabled: {} },
    healthConflicts: [],
    healthQueue: [],
    labs: [
      // HbA1c trajectory: four quarterly results, improving — the yearly story.
      { id: uid(), at: at(365, 9, 0), test: "hba1c", value: 8.9, unit: "%", refHigh: 7.0 },
      { id: uid(), at: at(275, 9, 0), test: "hba1c", value: 8.1, unit: "%", refHigh: 7.0 },
      { id: uid(), at: at(185, 9, 0), test: "hba1c", value: 7.6, unit: "%", refHigh: 7.0 },
      { id: uid(), at: at(94, 9, 0),  test: "hba1c", value: 7.2, unit: "%", refHigh: 7.0 },
      // Most recent full panel (94 days ago, same draw as the HbA1c).
      { id: uid(), at: at(94, 9, 0), test: "cholesterol",   value: 4.6,  unit: "mmol/L", refHigh: 5.5 },
      { id: uid(), at: at(94, 9, 0), test: "ldl",           value: 2.4,  unit: "mmol/L", refHigh: 3.0 },
      { id: uid(), at: at(94, 9, 0), test: "hdl",           value: 1.1,  unit: "mmol/L", refLow: 1.0 },
      { id: uid(), at: at(94, 9, 0), test: "triglycerides", value: 1.9,  unit: "mmol/L", refHigh: 2.0 },
      { id: uid(), at: at(94, 9, 0), test: "egfr",          value: 88,   unit: "mL/min", refLow: 60 },
      { id: uid(), at: at(94, 9, 0), test: "acr",           value: 1.8,  unit: "mg/mmol", refHigh: 2.5 }
    ],
    outbox: [],
    sync: { watermarks: {}, lastSyncAt: null },
    settings: {
      name: "Adam", unit: "mmol", theme: "system",
      targetLow: 3.9, targetHigh: 10.0, waterGoalMl: 2000, exerciseGoalMin: 150, weightTargetKg: 82,
      heightCm: 178,
      notifPrefs: defaultNotifPrefs(),
      a11y: { largeText: false, colorBlind: false },
      careTeam: [
        { name: "Dr Chen", role: "Endocrinologist", phone: "0400 000 001" },
        { name: "Dr Patel", role: "GP", phone: "0400 000 002" }
      ],
      emergencyContacts: [{ name: "Sarah", relation: "partner", phone: "0400 000 010" }]
    }
  };
}

/** Default notification policy — sensible out of the box, all customisable. */
export function defaultNotifPrefs(): NotifPrefs {
  return {
    enabled: true,
    checkTimes: { morning: "07:30", lunch: "12:30", dinner: "18:30", bedtime: "22:00" },
    repeat: { on: true, afterMinutes: 20, max: 2 },
    quiet: { on: true, start: "22:30", end: "07:00" },
    snoozeMinutes: 30,
    snoozedUntil: {},
    rules: {
      insulin_morning: { on: true, time: "07:30" },
      insulin_evening: { on: true, time: "18:30" },
      ozempic_weekly: { on: true, day: 3, time: "09:00" },   // Wednesday
      meds: { on: true },
      glucose_checks: { on: true },
      appointments: { on: true, hoursBefore: 24 },
      blood_tests: { on: true },
      refills: { on: true, daysBefore: 7 },
      missed_meds: { on: true },
      repeated_highs: { on: true },
      low_glucose: { on: true }
    }
  };
}

let cache: DB | null = null;
const listeners = new Set<() => void>();
function load(): DB {
  if (cache) return cache;
  if (typeof window === "undefined") return seed();
  try {
    const raw = localStorage.getItem(KEY);
    cache = raw ? (JSON.parse(raw) as DB) : seed();
    // Forward-migrate v1 blobs saved before sync support existed.
    if (!cache.outbox) cache.outbox = [];
    if (!cache.sync) cache.sync = { watermarks: {}, lastSyncAt: null };
    // v2 → v3: intelligence fields.
    if (!cache.screenings) cache.screenings = seed().screenings;
    if (!cache.safetyPlan) cache.safetyPlan = seed().safetyPlan;
    if (!cache.labs) cache.labs = seed().labs;
    if (!cache.settings.notifPrefs) cache.settings.notifPrefs = defaultNotifPrefs();
    if (!cache.settings.notifPrefs.checkTimes) cache.settings.notifPrefs.checkTimes = defaultNotifPrefs().checkTimes;
    if (!cache.settings.notifPrefs.repeat) cache.settings.notifPrefs.repeat = defaultNotifPrefs().repeat;
    if (!cache.settings.a11y) cache.settings.a11y = { largeText: false, colorBlind: false };
    if (!cache.achievementsSeen) cache.achievementsSeen = [];
    if (!cache.lastSeenVersion) cache.lastSeenVersion = "0.0.0";
    if (cache.welcomeSeen === undefined) cache.welcomeSeen = false;
    if (!cache.reportNotes) cache.reportNotes = {};
    if (!cache.imports) cache.imports = [];
    if (!cache.samples) cache.samples = [];
    if (!cache.healthPrefs) cache.healthPrefs = { master: false, enabled: {} };
    if (!cache.healthConflicts) cache.healthConflicts = [];
    if (!cache.healthQueue) cache.healthQueue = [];
    if (!cache.settings.careTeam) cache.settings.careTeam = seed().settings.careTeam;
    if (!cache.settings.emergencyContacts) cache.settings.emergencyContacts = seed().settings.emergencyContacts;
    if (!cache.settings.heightCm) cache.settings.heightCm = 178;
    if (!cache.meds.some(m => m.courseEndsAt || m.lastTakenAt)) cache.meds = seed().meds;
  } catch { cache = seed(); }
  if (!localStorage.getItem(KEY)) localStorage.setItem(KEY, JSON.stringify(cache));
  return cache;
}
function persist() {
  if (cache) localStorage.setItem(KEY, JSON.stringify(cache));
  listeners.forEach(l => l());
}
/** Collections that sync to Supabase (meds/appts stay reference data for now). */
const SYNCED: Collection[] = ["readings", "doses", "meals", "weights", "bps", "water", "exercise", "notifs", "samples"];

/**
 * The one write path. Runs the mutation, then diffs every synced collection
 * by row id + content: anything added or changed is enqueued in the outbox
 * with a client_updated_at stamp. Screens never talk to the network — they
 * mutate local state, and the sync engine drains the queue when it can.
 */
export function mutate(fn: (db: DB) => void) {
  const db = load();
  // Whole-state fingerprint BEFORE the mutation. If the mutation turns out
  // to change nothing (deliver()'s dedupe guard, idempotent boots, repeat
  // reminder passes), mutate() must be a TRUE no-op: no new object identity,
  // no persist, no listener notify, no sync nudge. Without this, any effect
  // that (a) depends on the db and (b) calls a guarded mutate becomes a
  // notify→effect→mutate→notify livelock the moment something else notifies
  // — which is exactly what froze production after the first sync completed.
  const fingerprintBefore = JSON.stringify(db);
  // Snapshot synced rows before the mutation (id → serialised content).
  const before = new Map<string, string>();
  for (const c of SYNCED) for (const row of db[c] as { id: string }[]) {
    before.set(`${c}:${row.id}`, JSON.stringify(row));
  }
  fn(db);
  if (JSON.stringify(db) === fingerprintBefore) return;   // nothing happened — say nothing
  // Diff after the mutation; enqueue inserts and updates (no hard deletes exist).
  const now = new Date().toISOString();
  for (const c of SYNCED) for (const row of db[c] as { id: string }[]) {
    const key = `${c}:${row.id}`;
    if (before.get(key) !== JSON.stringify(row)) {
      // Replace any earlier queued version of the same row — latest wins locally.
      db.outbox = db.outbox.filter(o => !(o.collection === c && o.rowId === row.id));
      db.outbox.push({ id: uid(), collection: c, rowId: row.id, cu: now, tries: 0 });
    }
  }
  cache = { ...db };
  persist();
  // Nudge the sync engine (lazy import avoids a cycle; no-op when offline/unconfigured).
  import("@/lib/sync/engine").then(m => m.requestSync()).catch(() => {});
}

/**
 * Apply rows that arrived FROM the server. Bypasses change capture entirely —
 * remote rows must never re-enter the outbox, or two devices would ping-pong
 * the same data forever.
 */
export function applyRemote(fn: (db: DB) => void) {
  const db = load();
  fn(db);
  cache = { ...db };
  persist();
}
/** Read the current DB without subscribing or side effects (sync engine, boots). */
export function getDB(): DB { return load(); }

/**
 * SSR snapshot must be referentially stable — React calls getServerSnapshot
 * repeatedly during hydration and treats a new object each time as a store
 * update, which can loop. One frozen seed for the whole server pass.
 */
let serverSnapshot: DB | null = null;
function getServerSnapshot(): DB { return (serverSnapshot ??= seed()); }

export function useDB(): DB {
  return useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => listeners.delete(cb); },
    () => load(),
    getServerSnapshot
  );
}
export function resetDemo() { cache = seed(); persist(); }

/* Selectors */
export function todayISO() { return new Date().toISOString().slice(0, 10); }
export function readingsSince(db: DB, days: number) {
  const cutoff = Date.now() - days * 86400000;
  return db.readings.filter(r => new Date(r.takenAt).getTime() >= cutoff);
}
export function latestReading(db: DB) {
  return [...db.readings].sort((a, b) => b.takenAt.localeCompare(a.takenAt))[0];
}
export function nextSlot(db: DB): Slot | null {
  const done = db.checksDone[todayISO()] ?? [];
  const order: Slot[] = ["morning", "lunch", "dinner", "bedtime"];
  return order.find(s => !done.includes(s)) ?? null;
}

/**
 * Health sync engine — consent-gated, queue-backed, conflict-safe.
 *
 * The three laws it enforces:
 *  1. CONSENT: nothing flows for a type unless its toggle is on (and the
 *     master switch too). Enforced here, not just in the UI.
 *  2. QUEUE: outbound writes survive offline and the absence of a native
 *     bridge — they wait in healthQueue and flush when one appears.
 *  3. NO SILENT OVERWRITES: an incoming value that collides with something
 *     the user recorded goes to the conflict list for a human decision.
 *     The platform proposes; the person disposes. Always.
 */
import { getDB, mutate, uid, type DB } from "@/lib/store";
import { nativeBridge } from "./bridge";
import type { HealthConflict, HealthSample, HealthType } from "./types";

/** Same-moment windows per type: within this, two entries are "the same". */
const CONFLICT_WINDOW_MS: Partial<Record<HealthType, number>> = {
  weight: 12 * 3600_000,          // two weights the same half-day
  blood_pressure: 30 * 60_000,
  exercise: 30 * 60_000
};

/**
 * Ingest verified samples. Returns what happened, for the UI:
 * added — new data; conflicts — parked for a decision; skipped — exact dupes.
 */
export function ingestSamples(samples: HealthSample[]): { added: number; conflicts: number; skipped: number } {
  const db = getDB();
  let added = 0, conflicts = 0, skipped = 0;
  const newConflicts: HealthConflict[] = [];

  const jobs = samples.filter(s => db.healthPrefs.master && db.healthPrefs.enabled[s.type]);

  mutate(d => {
    for (const s of jobs) {
      const t = new Date(s.at).getTime();

      if (s.type === "weight") {
        const clash = d.weights.find(w => Math.abs(new Date(w.at).getTime() - t) < CONFLICT_WINDOW_MS.weight!);
        if (clash && Math.abs(clash.kg - s.value) < 0.05) { skipped++; continue; }
        if (clash) {
          newConflicts.push({ id: uid(), type: "weight", incoming: s,
            existingLabel: `Logged here ${new Date(clash.at).toLocaleString("en-AU", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}`,
            existingValue: `${clash.kg} kg` });
          conflicts++; continue;
        }
        d.weights.push({ id: uid(), at: s.at, kg: s.value, note: `from ${s.origin}` });
        added++; continue;
      }

      if (s.type === "blood_pressure" && s.value2) {
        const clash = d.bps.find(b => Math.abs(new Date(b.at).getTime() - t) < CONFLICT_WINDOW_MS.blood_pressure!);
        if (clash && clash.sys === s.value && clash.dia === s.value2) { skipped++; continue; }
        if (clash) {
          newConflicts.push({ id: uid(), type: "blood_pressure", incoming: s,
            existingLabel: `Logged here ${new Date(clash.at).toLocaleString("en-AU", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}`,
            existingValue: `${clash.sys}/${clash.dia} mmHg` });
          conflicts++; continue;
        }
        d.bps.push({ id: uid(), at: s.at, sys: s.value, dia: s.value2 });
        added++; continue;
      }

      // Simple samples (steps / heart_rate / sleep / calories / walking):
      // per (type, day) — replacing a platform value with a newer platform
      // value is fine; replacing anything the USER touched is not possible
      // because these types are read-only platform data by design.
      const day = s.at.slice(0, 10);
      const existing = d.samples.find(x => x.type === s.type && x.at.slice(0, 10) === day);
      if (existing && existing.value === s.value) { skipped++; continue; }
      if (existing) { existing.value = s.value; existing.at = s.at; existing.origin = s.origin; added++; continue; }
      d.samples.push({ id: uid(), type: s.type as any, at: s.at, value: s.value, origin: s.origin });
      added++;
    }
    d.healthConflicts.push(...newConflicts);
  });
  return { added, conflicts, skipped };
}

/** Resolve one conflict the way the user chose. */
export function resolveConflict(id: string, choice: "keep_mine" | "use_incoming" | "keep_both") {
  mutate(d => {
    const c = d.healthConflicts.find(x => x.id === id);
    if (!c) return;
    if (choice !== "keep_mine") {
      const s = c.incoming;
      if (s.type === "weight") {
        if (choice === "use_incoming") {
          const t = new Date(s.at).getTime();
          const clash = d.weights.find(w => Math.abs(new Date(w.at).getTime() - t) < CONFLICT_WINDOW_MS.weight!);
          if (clash) { clash.kg = s.value; clash.note = `from ${s.origin} (replaced after review)`; }
        } else d.weights.push({ id: uid(), at: s.at, kg: s.value, note: `from ${s.origin}` });
      }
      if (s.type === "blood_pressure" && s.value2) {
        d.bps.push({ id: uid(), at: s.at, sys: s.value, dia: s.value2 });
      }
    }
    d.healthConflicts = d.healthConflicts.filter(x => x.id !== id);
  });
}

/**
 * Queue an outbound write (called from mutate paths when write-sharing is
 * on). Sits in the queue until a native bridge exists AND we're online.
 */
export function queueOutbound(type: HealthType, at: string, payload: Record<string, number | string>) {
  const db = getDB();
  if (!db.healthPrefs.master || !db.healthPrefs.enabled[type]) return;
  mutate(d => { d.healthQueue.push({ id: uid(), type, at, payload, queuedAt: new Date().toISOString() }); });
}

/** Flush the outbound queue through a native bridge, if one is present. */
export async function flushOutbound(): Promise<number> {
  const bridge = nativeBridge();
  if (!bridge || typeof navigator !== "undefined" && !navigator.onLine) return 0;
  const db = getDB();
  let flushed = 0;
  for (const job of [...db.healthQueue]) {
    try {
      const ok = await bridge.write(job.type, { ...job.payload, at: job.at });
      if (ok) { mutate(d => { d.healthQueue = d.healthQueue.filter(j => j.id !== job.id); }); flushed++; }
    } catch { break; }   // bridge trouble — leave the queue intact, retry later
  }
  return flushed;
}

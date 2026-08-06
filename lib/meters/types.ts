/**
 * Meter integration — the contracts everything plugs into.
 *
 * Design rules (why this survives new devices without redesign):
 *  1. A provider produces CANDIDATES, never readings. Every source — radio,
 *     file, camera, keyboard — converges on the same review step, and only
 *     a human turns a candidate into a reading. Machines propose; Adam
 *     disposes.
 *  2. Providers are registry entries implementing one interface. Adding a
 *     device = adding an adapter file + one registry line. Nothing upstream
 *     changes.
 *  3. No manufacturer coupling: the Bluetooth adapter speaks the Bluetooth
 *     SIG standard Glucose Service (0x1808), CSV maps ANY export by column,
 *     photo/OCR read any screen with digits on it.
 */
import type { Context } from "@/lib/store";

/** How a batch of readings physically arrived. */
export type SourceKind = "manual" | "bluetooth" | "csv" | "photo";

/** One proposed reading — unsaved, editable, awaiting human confirmation. */
export interface Candidate {
  key: string;               // stable key within the batch (list rendering)
  mmol: number;              // canonical mmol/L (adapters convert)
  takenAt: string;           // ISO — adapters map device/file time
  context?: Context;         // only when the source really knows it
  raw?: string;              // what the source actually said (shown in review)
  /** Duplicate suspicion, computed against existing data at review time. */
  duplicate?: boolean;
  /** Selected for saving — duplicates start deselected. */
  selected: boolean;
}

/** One completed (or abandoned) import — the sync-history record. */
export interface ImportRecord {
  id: string;
  at: string;                    // when the import finished
  kind: SourceKind;
  label: string;                 // device name / file name / "Photo"
  found: number;                 // candidates the source produced
  saved: number;                 // what survived review
  skippedDuplicates: number;
}

/** The provider contract — the whole extension surface. */
export interface MeterProvider {
  id: string;
  kind: SourceKind;
  name: string;
  description: string;
  /** Feature-detected honestly (e.g. Web Bluetooth absent on iPhone). */
  available: () => boolean;
  /** Why it's unavailable — shown instead of hiding the option. */
  unavailableReason?: string;
}

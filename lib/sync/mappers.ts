/**
 * Shape translation: local store rows ↔ Postgres rows.
 *
 * The local store keeps UI-friendly camelCase; the database speaks the
 * schema from 0001_init.sql. Each mapper pair is total for the fields the
 * app writes — anything the client doesn't own (created_at, updated_at,
 * deleted_at) is left to the database.
 */
import type { Collection, DB } from "@/lib/store";
import type { SyncedTable } from "@/lib/validation/schemas";

/** local collection name → Postgres table name */
export const TABLE_FOR: Record<Collection, SyncedTable> = {
  readings: "glucose_readings",
  doses: "insulin_doses",
  meals: "meals",
  weights: "weights",
  bps: "bp_readings",
  water: "water_intake",
  exercise: "exercise_sessions",
  notifs: "notification_history",
  samples: "health_samples"
};

/** UI slot/meal words → meal_type enum (they already match, snack included). */
const SITE_OK = new Set(["abdomen_ul","abdomen_ur","abdomen_ll","abdomen_lr","thigh_l","thigh_r","buttock_l","buttock_r","arm_l","arm_r"]);

/**
 * Convert one local row to its database representation.
 * `cu` is the client_updated_at captured when the row entered the outbox.
 * Returns null for rows that shouldn't sync (defensive: unknown collection).
 */
export function toDbRow(collection: Collection, row: any, cu: string, userId: string): Record<string, unknown> | null {
  const base = { id: row.id, user_id: userId, client_updated_at: cu };
  switch (collection) {
    case "readings":
      return { ...base, taken_at: row.takenAt, value_mmol: row.mmol, context: row.context,
        source: row.source ?? "manual", source_label: row.sourceLabel ?? null,
        import_batch_id: row.importBatchId ?? null, note: row.note ?? null };
    case "doses":
      return { ...base, taken_at: row.takenAt, kind: row.kind, units: row.units,
        reason: row.kind === "basal" ? "basal" : "meal",
        site: row.site && SITE_OK.has(row.site) ? row.site : null };
    case "samples":
      return { ...base, sampled_at: row.at, sample_type: row.type, value: row.value, origin: row.origin ?? null };
    case "meals":
      return { ...base, eaten_at: row.eatenAt, meal_type: row.mealType, description: row.description ?? null, total_carbs_g: row.carbsG };
    case "weights":
      return { ...base, measured_at: row.at, weight_kg: row.kg, note: row.note ?? null };
    case "bps":
      return { ...base, measured_at: row.at, systolic: row.sys, diastolic: row.dia, pulse: row.pulse ?? null };
    case "water":
      return { ...base, logged_at: row.at, volume_ml: row.ml };
    case "exercise":
      return { ...base, started_at: row.at, activity_type: row.type, duration_min: row.minutes, intensity: row.intensity };
    case "notifs":
      return { ...base, kind: row.kind, title: row.title, body: row.body, deep_link: row.href,
        status: row.read ? "opened" : "delivered" };
    default:
      return null;
  }
}

/**
 * Convert one database row back to the local shape and upsert it into the
 * store draft. Handles soft deletes: a tombstone removes the local row.
 */
export function applyDbRow(db: DB, collection: Collection, r: any): void {
  const list = db[collection] as any[];
  const i = list.findIndex(x => x.id === r.id);
  if (r.deleted_at) { if (i >= 0) list.splice(i, 1); return; }

  let local: any;
  switch (collection) {
    case "readings": local = { id: r.id, takenAt: r.taken_at, mmol: Number(r.value_mmol), context: r.context, note: r.note ?? undefined,
      source: r.source ?? undefined, sourceLabel: r.source_label ?? undefined, importBatchId: r.import_batch_id ?? undefined }; break;
    case "doses":    local = { id: r.id, takenAt: r.taken_at, kind: r.kind, brand: r.kind === "basal" ? "Lantus" : "NovoRapid", units: Number(r.units), site: r.site ?? undefined }; break;
    case "samples":  local = { id: r.id, at: r.sampled_at, type: r.sample_type, value: Number(r.value), origin: r.origin ?? undefined }; break;
    case "meals":    local = { id: r.id, eatenAt: r.eaten_at, mealType: r.meal_type, carbsG: Number(r.total_carbs_g ?? 0), description: r.description ?? undefined }; break;
    case "weights":  local = { id: r.id, at: r.measured_at, kg: Number(r.weight_kg), note: r.note ?? undefined }; break;
    case "bps":      local = { id: r.id, at: r.measured_at, sys: r.systolic, dia: r.diastolic, pulse: r.pulse ?? undefined }; break;
    case "water":    local = { id: r.id, at: r.logged_at, ml: r.volume_ml }; break;
    case "exercise": local = { id: r.id, at: r.started_at, type: r.activity_type, minutes: r.duration_min, intensity: r.intensity ?? "moderate" }; break;
    case "notifs":   local = { id: r.id, at: r.created_at ?? new Date().toISOString(), kind: r.kind, title: r.title, body: r.body ?? "", href: r.deep_link ?? "/", read: r.status === "opened" || r.status === "dismissed" }; break;
    default: return;
  }
  if (i >= 0) list[i] = local; else list.push(local);
}

/**
 * Zod schemas — the client-side twin of the database CHECK constraints.
 *
 * Same numbers, same enums, one source of truth per layer:
 *   form → schema.parse → outbox → Postgres CHECK (belt) → RLS (braces).
 * A payload that passes here will not bounce off the database.
 */
import { z } from "zod";

/** Shared: ISO timestamp that isn't unreasonably in the future (±5 min skew). */
const isoNotFuture = z.string().datetime({ offset: true }).or(z.string().datetime()).refine(
  (v) => new Date(v).getTime() <= Date.now() + 5 * 60 * 1000,
  { message: "Timestamp is in the future" }
);

export const glucoseContextEnum = z.enum(["fasting", "pre_meal", "post_meal", "bedtime", "night", "other"]);
export const injectionSiteEnum = z.enum([
  "abdomen_ul", "abdomen_ur", "abdomen_ll", "abdomen_lr",
  "thigh_l", "thigh_r", "buttock_l", "buttock_r", "arm_l", "arm_r"
]);

/** glucose_readings — value bounds match CHECK (1.1 … 33.3 mmol/L). */
export const glucoseReadingSchema = z.object({
  id: z.string().min(8),
  taken_at: isoNotFuture,
  value_mmol: z.number().min(1.1).max(33.3),
  context: glucoseContextEnum,
  source: z.enum(["manual", "meter", "cgm", "lab"]).default("manual"),
  source_label: z.string().max(120).nullish(),
  import_batch_id: z.string().max(64).nullish(),
  note: z.string().max(2000).nullish()
});

/** insulin_doses — units 0.5 … 100, site from the rotation enum. */
export const insulinDoseSchema = z.object({
  id: z.string().min(8),
  taken_at: isoNotFuture,
  kind: z.enum(["basal", "bolus", "mixed"]),
  units: z.number().min(0.5).max(100),
  reason: z.enum(["meal", "correction", "basal", "other"]).default("other"),
  site: injectionSiteEnum.nullish(),
  note: z.string().max(1000).nullish()
});

/** meals — carbs 0 … 500 g. */
export const mealSchema = z.object({
  id: z.string().min(8),
  eaten_at: isoNotFuture,
  meal_type: z.enum(["breakfast", "lunch", "dinner", "snack", "other"]),
  description: z.string().max(500).nullish(),
  total_carbs_g: z.number().min(0).max(500).nullish()
});

/** weights — 20 … 300 kg. */
export const weightSchema = z.object({
  id: z.string().min(8),
  measured_at: isoNotFuture,
  weight_kg: z.number().min(20).max(300),
  note: z.string().max(500).nullish()
});

/** health_samples — platform samples, one row per (day-)sample. */
export const healthSampleSchema = z.object({
  id: z.string().min(8),
  sampled_at: isoNotFuture,
  sample_type: z.enum(["steps", "heart_rate", "sleep", "calories", "walking"]),
  value: z.number().min(0).max(200000),
  origin: z.string().max(120).nullish(),
  client_updated_at: z.string()
});

/** bp_readings — physiologic bounds plus systolic > diastolic, like the CHECK. */
export const bpSchema = z.object({
  id: z.string().min(8),
  measured_at: isoNotFuture,
  systolic: z.number().int().min(60).max(260),
  diastolic: z.number().int().min(30).max(160),
  pulse: z.number().int().min(25).max(250).nullish()
}).refine((r) => r.systolic > r.diastolic, { message: "Systolic must exceed diastolic" });

/** water_intake — 10 … 3000 ml per entry. */
export const waterSchema = z.object({
  id: z.string().min(8),
  logged_at: isoNotFuture,
  volume_ml: z.number().int().min(10).max(3000)
});

/** exercise_sessions — 1 … 720 min. */
export const exerciseSchema = z.object({
  id: z.string().min(8),
  started_at: isoNotFuture,
  activity_type: z.string().min(1).max(100),
  duration_min: z.number().int().min(1).max(720),
  intensity: z.enum(["light", "moderate", "vigorous"]).nullish()
});

/** notification_history — client only flips status fields. */
export const notificationSchema = z.object({
  id: z.string().min(8),
  kind: z.string().min(1),
  title: z.string().min(1),
  body: z.string().nullish(),
  deep_link: z.string().nullish(),
  status: z.enum(["scheduled", "sent", "delivered", "opened", "dismissed", "failed"])
});

/** Registry the sync engine walks: table name → schema. */
export const tableSchemas = {
  glucose_readings: glucoseReadingSchema,
  insulin_doses: insulinDoseSchema,
  meals: mealSchema,
  weights: weightSchema,
  bp_readings: bpSchema,
  health_samples: healthSampleSchema,
  water_intake: waterSchema,
  exercise_sessions: exerciseSchema,
  notification_history: notificationSchema
} as const;
export type SyncedTable = keyof typeof tableSchemas;

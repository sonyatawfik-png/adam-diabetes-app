/**
 * Plain language — one place where medical vocabulary becomes human.
 * Adam is new to all of this. Words like "bolus" and "GMI" are for the
 * reports his doctor reads; the app itself speaks the way a kind nurse does.
 */
import type { Range } from "@/lib/medical";

/** Insulin kinds, translated. "Bolus/basal" never appears on a screen Adam reads. */
export const plainInsulinKind: Record<string, string> = {
  bolus: "mealtime insulin",
  basal: "background insulin",
  mixed: "insulin"
};

/** What each medication is *for*, in one warm sentence. Keyed by name. */
export const plainMedPurpose: Record<string, string> = {
  NovoRapid: "Taken with meals — works fast, helps with the food you're about to eat.",
  Lantus: "Once at bedtime — works quietly in the background all day.",
  Ozempic: "Just once a week — helps your body do more with its own insulin.",
  Metformin: "With breakfast and dinner — helps your body use sugar better.",
  Amoxicillin: "An antibiotic course — finish the whole course, even when you feel fine."
};

/**
 * A gentle, honest interpretation of a reading — shown live as Adam types.
 * Never judgmental: a high number is information, not a report card.
 */
export function plainReadingLine(range: Range): string {
  switch (range) {
    case "in": return "Right where you want it.";
    case "high": return "A bit high — no drama. Jotting what you ate helps spot patterns.";
    case "low": return "Below your zone — let's take care of that first.";
  }
}

/** Rotating end-of-check encouragements — small, true, never gushing. */
const AFFIRMATIONS = [
  "Logged. That's the whole job.",
  "Done — future you says thanks.",
  "Saved. Small steps, steady progress.",
  "In the book. Nicely done."
];
export function affirmation(seed: number): string {
  return AFFIRMATIONS[Math.abs(seed) % AFFIRMATIONS.length];
}

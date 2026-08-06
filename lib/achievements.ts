/**
 * Achievements + streaks — earned by the data, computed like everything else.
 * Definitions are pure predicates over the store; the boot component detects
 * newly satisfied ones, congratulates once, and remembers.
 */
import type { DB } from "@/lib/store";
import { timeInRange } from "@/lib/medical";
import { readingsSince } from "@/lib/store";

/**
 * Current daily streak: consecutive days (ending today or yesterday) with at
 * least one glucose reading. Yesterday-anchored so the streak doesn't read 0
 * at 7 am before the first check.
 */
export function currentStreak(db: DB): number {
  const days = new Set(db.readings.map(r => r.takenAt.slice(0, 10)));
  let streak = 0;
  const d = new Date();
  if (!days.has(d.toISOString().slice(0, 10))) d.setDate(d.getDate() - 1);   // anchor
  while (days.has(d.toISOString().slice(0, 10))) { streak++; d.setDate(d.getDate() - 1); }
  return streak;
}

/** Days on which all four checks were completed. */
function perfectDays(db: DB): number {
  return Object.values(db.checksDone).filter(slots => slots.length >= 4).length;
}

export interface Achievement { id: string; icon: string; title: string; desc: string; earned: (db: DB) => boolean; }

/** The trophy case. Ordered roughly by how soon each can be earned. */
export const ACHIEVEMENTS: Achievement[] = [
  { id: "first_reading", icon: "🩸", title: "First drop", desc: "Log your first glucose reading",
    earned: db => db.readings.length >= 1 },
  { id: "perfect_day", icon: "✅", title: "Full house", desc: "Complete all four checks in one day",
    earned: db => perfectDays(db) >= 1 },
  { id: "streak_3", icon: "🔥", title: "Warming up", desc: "A 3-day logging streak",
    earned: db => currentStreak(db) >= 3 },
  { id: "streak_7", icon: "⚡", title: "One full week", desc: "A 7-day logging streak",
    earned: db => currentStreak(db) >= 7 },
  { id: "streak_30", icon: "🏆", title: "The habit", desc: "A 30-day logging streak",
    earned: db => currentStreak(db) >= 30 },
  { id: "readings_100", icon: "💯", title: "Century", desc: "100 readings on record",
    earned: db => db.readings.length >= 100 },
  { id: "tir_80", icon: "🎯", title: "In the zone", desc: "80% time in range across a week",
    earned: db => {
      const vals = readingsSince(db, 7).map(r => r.mmol);
      return vals.length >= 12 && timeInRange(vals, db.settings.targetLow, db.settings.targetHigh).inRange >= 80;
    } },
  { id: "hydrated", icon: "💧", title: "Well watered", desc: "Hit the daily water goal",
    earned: db => {
      const byDay = new Map<string, number>();
      db.water.forEach(w => byDay.set(w.at.slice(0, 10), (byDay.get(w.at.slice(0, 10)) ?? 0) + w.ml));
      return [...byDay.values()].some(v => v >= db.settings.waterGoalMl);
    } },
  { id: "mover", icon: "🏃", title: "Mover", desc: "Reach the weekly exercise goal",
    earned: db => db.exercise
      .filter(e => new Date(e.at).getTime() >= Date.now() - 7 * 86400000)
      .reduce((a, b) => a + b.minutes, 0) >= db.settings.exerciseGoalMin },
  { id: "paper_trail", icon: "📄", title: "Paper trail", desc: "Weight, BP and meals all logged in one week",
    earned: db => {
      const cutoff = Date.now() - 7 * 86400000;
      const recent = (xs: { at?: string; eatenAt?: string }[]) =>
        xs.some(x => new Date((x.at ?? x.eatenAt)!).getTime() >= cutoff);
      return recent(db.weights) && recent(db.bps) && recent(db.meals);
    } }
];

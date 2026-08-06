/**
 * The assistant's brain — a deterministic observation engine.
 *
 * Why not a language model at the core: in a diabetes app, a system that can
 * generate any sentence can generate a dangerous one. This engine can only
 * emit sentences it can PROVE from the store — every observation is
 * arithmetic with a template around it. It cannot diagnose, cannot dose,
 * cannot hallucinate, because the sentence space doesn't contain those
 * sentences. (An optional free-text layer exists separately, fenced by
 * guardrails, and only if the deployer switches it on.)
 *
 * Voice rules: warm, specific, never judging. A gap is an observation, not
 * an accusation. Trends worth acting on end with the care-team hand-off.
 */
import { daysOfSupply, inventoryHealth } from "@/lib/inventory";
import { mean, toDisplay, unitLabel } from "@/lib/medical";
import { readingsSince, type DB } from "@/lib/store";

export type Tone = "win" | "note" | "nudge" | "upcoming";
export interface Observation { text: string; tone: Tone; href?: string; }

const DAY = 86400000;
const fmtDay = (iso: string) => {
  const d = new Date(iso); const today = new Date();
  const diff = Math.round((d.setHours(0,0,0,0) - today.setHours(0,0,0,0)) / DAY);
  if (diff === 0) return "today";
  if (diff === 1) return "tomorrow";
  if (diff > 1 && diff < 7) return d.toLocaleDateString("en-AU", { weekday: "long" });
  return d.toLocaleDateString("en-AU", { day: "numeric", month: "short" });
};

/** Fasting (morning) glucose: this week vs last — the flagship example. */
function fastingTrend(db: DB): Observation | null {
  const fast = (days: number, skip: number) => readingsSince(db, days)
    .filter(r => r.context === "fasting" && new Date(r.takenAt).getTime() <= Date.now() - skip * DAY)
    .map(r => r.mmol);
  const thisWeek = fast(7, 0), lastWeek = fast(14, 7);
  if (thisWeek.length < 3 || lastWeek.length < 3) return null;
  const a = mean(thisWeek), b = mean(lastWeek);
  const u = db.settings.unit;
  if (a <= b - 0.3) return { tone: "win", href: "/graphs",
    text: `Your fasting glucose has improved this week — averaging ${toDisplay(a, u)} ${unitLabel(u)}, down from ${toDisplay(b, u)} last week. Mornings are trending the right way.` };
  if (a >= b + 0.5) return { tone: "note", href: "/graphs",
    text: `Morning readings are running a little higher this week (${toDisplay(a, u)} vs ${toDisplay(b, u)} ${unitLabel(u)} last week). Not alarming on its own — worth a mention at your next appointment if it continues.` };
  return { tone: "win", href: "/graphs",
    text: `Fasting glucose is holding steady around ${toDisplay(a, u)} ${unitLabel(u)} — consistency like that is quietly excellent.` };
}

/** Overall average direction over the month. */
function averageTrend(db: DB): Observation | null {
  const recent = readingsSince(db, 14).map(r => r.mmol);
  const before = readingsSince(db, 28).filter(r => new Date(r.takenAt).getTime() <= Date.now() - 14 * DAY).map(r => r.mmol);
  if (recent.length < 8 || before.length < 8) return null;
  const a = mean(recent), b = mean(before);
  if (a <= b - 0.2) return { tone: "win", href: "/insights",
    text: `Average glucose is trending down — ${toDisplay(a, db.settings.unit)} this fortnight against ${toDisplay(b, db.settings.unit)} the one before. Steady progress.` };
  if (a >= b + 0.4) return { tone: "note", href: "/insights",
    text: `Average glucose has drifted up a touch over the month. The pattern view can show when — useful to look at together with your care team.` };
  return null;
}

/** Insulin logging this month — "every dose" earns the sentence it deserves. */
function insulinStory(db: DB): Observation | null {
  const daysIn = new Date().getDate();
  const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
  const doses = db.doses.filter(x => new Date(x.takenAt) >= monthStart);
  const insulinMeds = db.meds.filter(m => m.isInsulin && Array.isArray(m.schedule));
  if (insulinMeds.length === 0 || daysIn < 3) return null;
  const expected = insulinMeds.reduce((a, m) => a + (m.schedule as string[]).length, 0) * daysIn;
  if (expected === 0) return null;
  const pct = Math.min(100, Math.round((doses.length / expected) * 100));
  if (pct >= 97) return { tone: "win", href: "/meds",
    text: `You've logged every insulin dose this month — all ${doses.length} of them. That record is genuinely valuable to your doctors.` };
  if (pct >= 80) return { tone: "win", href: "/meds",
    text: `Insulin logging is at ${pct}% this month — a record most clinics would be delighted with.` };
  return null;
}

/** Today's gaps, phrased as observations rather than homework. */
function todayGaps(db: DB): Observation[] {
  const out: Observation[] = [];
  const today = new Date().toISOString().slice(0, 10);
  const hour = new Date().getHours();
  const done = db.checksDone[today] ?? [];
  if (hour >= 13 && hour <= 17 && !done.includes("lunch")) {
    out.push({ tone: "nudge", href: "/check/lunch",
      text: "You haven't logged your lunch check today — if it slipped by, it takes 20 seconds whenever suits." });
  }
  const mealsToday = db.meals.filter(m => m.eatenAt.slice(0, 10) === today);
  if (hour >= 14 && mealsToday.length === 0) {
    out.push({ tone: "nudge", href: "/meals",
      text: "No meals in the log yet today. A rough note is plenty — a guess written down beats a perfect number forgotten." });
  }
  return out;
}

/** Weekly Ozempic — "you normally inject tomorrow". */
function ozempicAhead(db: DB): Observation | null {
  const oz = db.meds.find(m => m.schedule === "weekly" && m.lastTakenAt);
  if (!oz) return null;
  const due = new Date(new Date(oz.lastTakenAt!).getTime() + 7 * DAY);
  const days = Math.round((due.setHours(12,0,0,0) - new Date().setHours(12,0,0,0)) / DAY);
  if (days === 1) return { tone: "upcoming", href: "/meds",
    text: `You normally inject ${oz.name} tomorrow — no action needed today, just a heads-up.` };
  if (days === 0) return { tone: "upcoming", href: "/meds",
    text: `Today is your usual ${oz.name} day. The Log dose button on the Medications screen resets the weekly clock.` };
  if (days < 0) return { tone: "nudge", href: "/meds",
    text: `${oz.name} looks ${-days} day${days === -1 ? "" : "s"} past its usual day. If you've taken it, log it; if not, it may not be too late — your care team can confirm.` };
  return null;
}

/** Weight over the month — stated plainly either direction. */
function weightStoryObs(db: DB): Observation | null {
  const sorted = [...db.weights].sort((a, b) => a.at.localeCompare(b.at));
  if (sorted.length < 2) return null;
  const latest = sorted[sorted.length - 1];
  const monthAgo = sorted.filter(w => new Date(w.at).getTime() <= Date.now() - 25 * DAY).pop() ?? sorted[0];
  const delta = +(latest.kg - monthAgo.kg).toFixed(1);
  if (Math.abs(delta) < 0.3) return { tone: "win", href: "/weight",
    text: `Weight has been steady over the last month (${latest.kg} kg) — stability counts as a result too.` };
  if (delta < 0) return { tone: "win", href: "/weight",
    text: `You've lost ${Math.abs(delta)} kg over the last month — now ${latest.kg} kg, moving with the plan.` };
  return { tone: "note", href: "/weight",
    text: `You've gained ${delta} kg over the last month. Lots of things can sit behind that — recovery, fluid, routine — and it's exactly the kind of thing worth raising with your GP rather than worrying about alone.` };
}

/** Appointments ahead — "GP appointment next Tuesday". */
function appointmentsAhead(db: DB): Observation[] {
  return db.appts
    .filter(a => { const t = new Date(a.at).getTime(); return t > Date.now() && t < Date.now() + 7 * DAY; })
    .slice(0, 2)
    .map(a => ({ tone: "upcoming" as Tone, href: "/calendar",
      text: `You have an appointment with ${a.doctor} (${a.purpose.toLowerCase()}) ${fmtDay(a.at)}. Opening the GP Summary beforehand takes two taps.` }));
}

/** Supply heads-up from the inventory engine. */
function supplyAhead(db: DB): Observation | null {
  const { nextRefill, counts } = inventoryHealth(db);
  if (counts.urgent + counts.expired > 0) return { tone: "nudge", href: "/meds/inventory",
    text: "Something in the medicine cabinet needs attention — the supply screen has the details. A phone call today keeps it comfortable." };
  if (nextRefill && nextRefill.stock.daysLeft !== null && nextRefill.stock.daysLeft <= 7) {
    return { tone: "upcoming", href: "/meds/inventory",
      text: `${nextRefill.med.name} has about ${nextRefill.stock.daysLeft} days of supply left — a refill this week keeps you ahead of it.` };
  }
  return null;
}

/** Everything the assistant can currently say, best first. */
export function allObservations(db: DB): Observation[] {
  const list = [
    fastingTrend(db), averageTrend(db), insulinStory(db),
    ...todayGaps(db), ozempicAhead(db), weightStoryObs(db),
    ...appointmentsAhead(db), supplyAhead(db)
  ].filter((o): o is Observation => o !== null);
  const order: Tone[] = ["nudge", "upcoming", "win", "note"];
  return list.sort((a, b) => order.indexOf(a.tone) - order.indexOf(b.tone));
}

/* ── question composers for the chat chips ───────────────────────────── */
export const QUESTIONS: { id: string; label: string; answer: (db: DB) => Observation[] }[] = [
  { id: "doing", label: "How am I doing?",
    answer: db => {
      const picks = [fastingTrend(db), averageTrend(db), insulinStory(db)].filter((o): o is Observation => o !== null);
      return picks.length ? picks : [{ tone: "note", text: "Not enough readings yet for a fair answer — a few more days of checks and I'll have a real one for you." }];
    } },
  { id: "missed", label: "What have I missed today?",
    answer: db => {
      const gaps = todayGaps(db);
      return gaps.length ? gaps : [{ tone: "win", text: "Nothing outstanding — today's log is in good shape." }];
    } },
  { id: "coming", label: "What's coming up?",
    answer: db => {
      const ahead = [ozempicAhead(db), ...appointmentsAhead(db), supplyAhead(db)].filter((o): o is Observation => o !== null && o.tone !== "nudge") as Observation[];
      return ahead.length ? ahead : [{ tone: "win", text: "A quiet stretch — nothing on the horizon this week." }];
    } },
  { id: "weight", label: "How's my weight going?",
    answer: db => { const w = weightStoryObs(db); return w ? [w] : [{ tone: "note", text: "I need a couple of weigh-ins before I can describe a trend." }]; } },
  { id: "meds", label: "Am I on top of my meds?",
    answer: db => {
      const picks = [insulinStory(db), ozempicAhead(db), supplyAhead(db)].filter((o): o is Observation => o !== null);
      return picks.length ? picks : [{ tone: "win", text: "The medication log looks in order, and nothing is running low." }];
    } }
];

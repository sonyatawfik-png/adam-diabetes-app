/** QA harness part 2 — clinical math + observation engine over the seed. */
// Shim browser globals BEFORE importing the store.
const mem = new Map<string, string>();
(globalThis as any).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, v),
  removeItem: (k: string) => void mem.delete(k)
};
(globalThis as any).window = globalThis;

import { sfloat } from "../lib/meters/bluetooth";
import { toDisplay, fromInput, classify, gmi } from "../lib/medical";
import { getDB } from "../lib/store";
import { stockOf, daysOfSupply, projectedUsage, inventoryHealth } from "../lib/inventory";
import { allObservations, QUESTIONS } from "../lib/assistant/observations";
import { evaluate } from "../lib/intelligence/alerts";

let pass = 0, fail = 0;
const check = (n: string, c: boolean, d = "") => c ? pass++ : (fail++, console.log(`  ✗ FAIL: ${n} ${d}`));

/* SFLOAT (IEEE-11073) */
check("sfloat: plain positive", sfloat(0x0064) === 100);
check("sfloat: negative exponent", Math.abs(sfloat(0xF064) - 10) < 1e-9, String(sfloat(0xF064)));   // 100×10⁻¹
check("sfloat: negative mantissa", sfloat(0x0FFF) === -1, String(sfloat(0x0FFF)));

/* unit conversion round-trips */
check("mmol↔mg/dL round trip", Math.abs(fromInput(parseFloat(toDisplay(6.2, "mgdl")), "mgdl") - 6.2) < 0.06);
check("classify boundaries", classify(3.9, 3.9, 10.0) === "in" && classify(3.8, 3.9, 10.0) === "low" && classify(10.1, 3.9, 10.0) === "high");
check("gmi sane", gmi(7.0) > 5.5 && gmi(7.0) < 7.5, String(gmi(7.0)));

/* inventory over the seed */
const db = getDB();
const oz = db.meds.find(m => m.name === "Ozempic")!;
const ozStock = stockOf(oz, db)!;
// PROPERTY tests, not wall-clock constants: the original checks asserted
// "1 dose left / flagged low", which is only true after 9am local — before
// then, "21 days ago at 09:00" is 20.8 elapsed days and 2-left is CORRECT.
// A test must not encode the hour its author ran it at.
const elapsedDays = (Date.now() - new Date(oz.inventory!.refilledAt).getTime()) / 86400000;
const expectedUsed = Math.floor(elapsedDays / 7);
check("inventory: weekly usage = floor(elapsed/7), stock consistent",
  ozStock.current === Math.max(0, oz.inventory!.startQty - expectedUsed),
  JSON.stringify({ elapsedDays: +elapsedDays.toFixed(2), expectedUsed, current: ozStock.current }));
check("inventory: status consistent with daysLeft vs threshold",
  ozStock.daysLeft === null
    || (ozStock.status === "ok") === (ozStock.daysLeft > oz.inventory!.refillThresholdDays && ozStock.current > 0),
  JSON.stringify({ daysLeft: ozStock.daysLeft, threshold: oz.inventory!.refillThresholdDays, status: ozStock.status }));
const novo = db.meds.find(m => m.name === "NovoRapid")!;
const novoStock = stockOf(novo, db)!;
check("inventory: insulin usage from ACTUAL doses", !novoStock.usageIsEstimate && novoStock.perDay > 0, JSON.stringify({ perDay: novoStock.perDay }));
check("inventory: daysOfSupply falls back for non-inventory meds",
  daysOfSupply({ ...novo, inventory: undefined } as never, db) === novo.refillDays);
const yr = projectedUsage(novo, db, 365);
check("inventory: annual projection has cost", yr.cost !== null && yr.refills >= 1, JSON.stringify(yr));
check("inventory: fleet health counts consistent",
  (() => { const h = inventoryHealth(db); return h.counts.ok + h.counts.low + h.counts.urgent + h.counts.expired === h.tracked.length; })());

/* observation engine + guarantees */
const obs = allObservations(db);
check("observations: seed produces some", obs.length >= 3, String(obs.length));
const everything = [...obs.map(o => o.text), ...QUESTIONS.flatMap(q => q.answer(db).map(a => a.text))].join(" ");
check("SAFETY: no dose advice in any possible sentence",
  !/\b(increase|decrease|reduce|adjust)\b[^.]*\b(dose|units|insulin)\b/i.test(everything));
check("SAFETY: no diagnostic language",
  !/\byou (have|might have|probably have) (a |an )?(condition|infection|disease|diabetes complication|hypo|hyper|neuropathy|ketoacidosis)/i.test(everything));
check("assistant grammar: appointments read naturally", !/\ba Dr /.test(everything));
QUESTIONS.forEach(q => check(`assistant: "${q.label}" answers`, q.answer(db).length > 0));

/* intelligence engine runs clean over seed */
const insights = evaluate(db);
check("intelligence: evaluates without throwing, ids unique",
  new Set(insights.map(i => i.id)).size === insights.length, `${insights.length} insights`);

console.log(`\nQA harness 2: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

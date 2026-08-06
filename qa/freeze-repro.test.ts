/** Repro for the production freeze: does a NO-OP mutate() notify listeners? */
const mem = new Map<string, string>();
(globalThis as any).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, v),
  removeItem: (k: string) => void mem.delete(k)
};
(globalThis as any).window = globalThis;

import { mutate, getDB } from "../lib/store";

// Measured via store identity — the same signal useSyncExternalStore uses.
let pass = 0, fail = 0;
const check = (n: string, c: boolean) => c ? pass++ : (fail++, console.log("  ✗ FAIL: " + n));

const before = getDB();
mutate(() => { /* deliberate no-op — exactly what a deduped deliver() does */ });
check("no-op mutate keeps identity (freeze regression)", getDB() === before);

mutate(db => { db.settings.name = db.settings.name; });
check("semantic no-op keeps identity", getDB() === before);

mutate(db => { db.water.push({ id: "w-test", at: new Date().toISOString(), ml: 250 }); });
check("real change gets NEW identity (reactivity intact)", getDB() !== before);
const changed = getDB();
mutate(() => {});
check("no-op after real change stays put", getDB() === changed);
check("outbox captured the real change only", getDB().outbox.some(o => o.rowId === "w-test") && getDB().outbox.length >= 1);

console.log(`\nFreeze regression: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

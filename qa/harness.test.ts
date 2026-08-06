/**
 * QA harness — executable checks over the pure layers, run with tsx.
 * Philosophy: feed each function the inputs a hostile Tuesday would.
 */
import { importCsv } from "../lib/meters/csv";
import { parseAppleHealthXml } from "../lib/health/bridge";

let pass = 0, fail = 0;
function check(name: string, cond: boolean, detail = "") {
  if (cond) { pass++; }
  else { fail++; console.log(`  ✗ FAIL: ${name} ${detail}`); }
}

/* ── CSV importer vs hostile files ─────────────────────────────────── */
{
  const r1 = importCsv('Date;Result\n"2026-08-01 08:00";110\n2026-08-02 08:00;95\ngarbage;;;\n2026-08-03;180');
  check("csv: mg/dL detected & converted", r1.candidates.length === 3 && Math.abs(r1.candidates[0].mmol - 6.1) < 0.15, JSON.stringify(r1.candidates[0] ?? {}));
  const r2 = importCsv("time,bg mmol\n2026-08-01T08:00,6.2\n2026-08-01T12:00,5.4");
  check("csv: mmol via header", r2.candidates.length === 2 && r2.candidates[0].mmol === 6.2, JSON.stringify(r2));
  const r3 = importCsv("just,one,line");
  check("csv: headerless junk rejected gracefully", r3.candidates.length === 0 && r3.note.length > 0);
  const r4 = importCsv("Date,Glucose\n2026-08-01,999\n2026-08-01,0.2");
  check("csv: out-of-bounds values dropped", r4.candidates.every(c => c.mmol >= 1.1 && c.mmol <= 33.3));
  const bomb = "Date,Glucose\n" + Array.from({ length: 50000 }, (_, i) => `2026-01-01T${String(i % 24).padStart(2, "0")}:00,6.${i % 9}`).join("\n");
  const t0 = Date.now(); const r5 = importCsv(bomb);
  check("csv: 50k rows parse < 2s", Date.now() - t0 < 2000 && r5.candidates.length > 40000, `${Date.now() - t0}ms n=${r5.candidates.length}`);
}

/* ── Apple Health XML vs hostile exports ───────────────────────────── */
{
  const xml = `<?xml version="1.0"?>
<Record type="HKQuantityTypeIdentifierBodyMass" unit="lb" startDate="2026-08-01 08:00:00 +1000" value="205"/>
<Record type="HKQuantityTypeIdentifierStepCount" unit="count" startDate="2026-08-01 09:00:00 +1000" value="4000"/>
<Record type="HKQuantityTypeIdentifierStepCount" unit="count" startDate="2026-08-01 15:00:00 +1000" value="3000"/>
<Record type="HKQuantityTypeIdentifierBloodPressureSystolic" unit="mmHg" startDate="2026-08-01 10:00:00 +1000" value="128"/>
<Record type="HKQuantityTypeIdentifierBloodPressureDiastolic" unit="mmHg" startDate="2026-08-01 10:00:00 +1000" value="82"/>
<Record type="HKCategoryTypeIdentifierSleepAnalysis" startDate="2026-08-01 23:00:00 +1000" endDate="2026-08-02 06:30:00 +1000" value="HKCategoryValueSleepAnalysisAsleepCore"/>
<Record type="HKQuantityTypeIdentifierBodyMass" unit="lb" startDate="BROKEN" value="205"/>
<Record type="HKQuantityTypeIdentifierBodyMass" unit="kg" startDate="2026-08-02 08:00:00 +1000" value="NaNish"/>`;
  const all = new Set(["weight", "steps", "blood_pressure", "sleep"]);
  const s = parseAppleHealthXml(xml, all as never);
  check("xml: lb→kg", s.some(x => x.type === "weight" && Math.abs(x.value - 93.0) < 0.2), JSON.stringify(s.filter(x => x.type === "weight")));
  check("xml: steps aggregated per day", s.some(x => x.type === "steps" && x.value === 7000), JSON.stringify(s.filter(x => x.type === "steps")));
  check("xml: BP halves re-paired", s.some(x => x.type === "blood_pressure" && x.value === 128 && x.value2 === 82));
  check("xml: sleep summed", s.some(x => x.type === "sleep" && Math.abs(x.value - 7.5) < 0.1), JSON.stringify(s.filter(x => x.type === "sleep")));
  check("xml: broken rows dropped, not fatal", s.filter(x => x.type === "weight").length === 1);
  const none = parseAppleHealthXml(xml, new Set(["heart_rate"]) as never);
  check("xml: consent enforced at parse", none.length === 0, JSON.stringify(none));
}

console.log(`\nQA harness: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

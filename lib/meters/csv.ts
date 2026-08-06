/**
 * CSV adapter — imports ANY meter software's export by auto-detecting
 * columns rather than expecting one vendor's layout.
 *
 * Detection heuristics (surfaced in the review step, never silent):
 *  • date/time column: header keywords, else the column that parses as dates
 *  • glucose column: header keywords, else the numeric column whose values
 *    fit glucose ranges
 *  • units: header says mmol/mg — else magnitude (median > 30 ⇒ mg/dL)
 */
import type { Candidate } from "./types";

/** Minimal CSV split with quote handling — no dependency for a text format. */
function parseCsv(text: string): string[][] {
  return text.split(/\r?\n/).filter(l => l.trim()).map(line => {
    const cells: string[] = []; let cur = ""; let inQ = false;
    for (const ch of line) {
      if (ch === '"') inQ = !inQ;
      else if ((ch === "," || ch === ";") && !inQ) { cells.push(cur.trim()); cur = ""; }
      else cur += ch;
    }
    cells.push(cur.trim());
    return cells;
  });
}

const DATE_WORDS = ["date", "time", "timestamp", "datetime", "recorded"];
const GLUCOSE_WORDS = ["glucose", "bg", "reading", "value", "result", "mmol", "mg/dl", "mgdl"];

export function importCsv(text: string): { candidates: Candidate[]; note: string } {
  const rows = parseCsv(text);
  if (rows.length < 2) return { candidates: [], note: "The file has no data rows." };
  const header = rows[0].map(h => h.toLowerCase());
  const body = rows.slice(1);

  /** Best column for a role: header keywords first, then content sniffing. */
  const findCol = (words: string[], test: (v: string) => boolean): number => {
    const byHeader = header.findIndex(h => words.some(w => h.includes(w)));
    if (byHeader >= 0) return byHeader;
    for (let c = 0; c < header.length; c++) {
      const hits = body.slice(0, 10).filter(r => r[c] && test(r[c])).length;
      if (hits >= Math.min(5, body.length)) return c;
    }
    return -1;
  };
  const dateCol = findCol(DATE_WORDS, v => !Number.isNaN(Date.parse(v)));
  const valCol = findCol(GLUCOSE_WORDS, v => { const n = parseFloat(v); return !Number.isNaN(n) && n > 0.5 && n < 700; });
  if (dateCol < 0 || valCol < 0) {
    return { candidates: [], note: "Couldn't find date and glucose columns — the file needs one of each." };
  }

  // Units: header hint, else magnitude of the median value.
  const nums = body.map(r => parseFloat(r[valCol])).filter(n => !Number.isNaN(n)).sort((a, b) => a - b);
  const median = nums[Math.floor(nums.length / 2)] ?? 0;
  const headerSaysMg = header[valCol]?.includes("mg");
  const headerSaysMmol = header[valCol]?.includes("mmol");
  const isMgdl = headerSaysMg || (!headerSaysMmol && median > 30);

  const candidates: Candidate[] = [];
  body.forEach((r, i) => {
    const t = Date.parse(r[dateCol]); const n = parseFloat(r[valCol]);
    if (Number.isNaN(t) || Number.isNaN(n)) return;
    const mmol = +(isMgdl ? n / 18.016 : n).toFixed(1);
    if (mmol < 1.1 || mmol > 33.3) return;                 // clinical bounds
    candidates.push({ key: `csv-${i}`, mmol, takenAt: new Date(t).toISOString(),
      raw: `${r[valCol]} ${isMgdl ? "mg/dL" : "mmol/L"}`, selected: true });
  });
  return {
    candidates,
    note: `Detected "${rows[0][dateCol]}" as time and "${rows[0][valCol]}" as glucose (${isMgdl ? "mg/dL, converted" : "mmol/L"}).`
  };
}

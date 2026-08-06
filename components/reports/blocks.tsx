"use client";
/**
 * Report building blocks — sections, stat tables, flags and paper-palette
 * charts. Reports are documents: fixed light colours (never theme tokens),
 * quiet typography, tabular numerals everywhere.
 */
import { ResponsiveContainer } from "recharts";

/** Fixed chart palette for paper — matches the light-mode clinical tokens. */
export const PAPER = {
  accent: "#0FA396", low: "#E0352B", high: "#CC8400", data: "#2D7FD3",
  mute: "#5B6572", grid: "rgba(0,0,0,0.08)"
};

/** A titled report section with consistent spacing. */
export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-6">
      <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-black/50">{title}</h2>
      {children}
    </section>
  );
}

/** Label/value rows — the statistics workhorse. */
export function StatTable({ rows }: { rows: [string, string][] }) {
  return (
    <table className="w-full text-sm">
      <tbody>
        {rows.map(([k, v]) => (
          <tr key={k} className="border-b border-black/5">
            <td className="py-1.5 pr-4 text-black/70">{k}</td>
            <td className="py-1.5 text-right font-semibold tabular-nums">{v}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Fixed-height chart region that prints cleanly (SVG, no animation). */
export function PaperChart({ height = 200, children }: { height?: number; children: React.ReactElement }) {
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer>
    </div>
  );
}

/** Prose paragraph for the medical summary — the two sentences that matter. */
export function Summary({ text }: { text: string }) {
  return <p className="text-sm leading-relaxed text-black/80">{text}</p>;
}

/** Discussion points — data-driven observations, framed for the care team. */
export function Discussion({ points }: { points: string[] }) {
  if (!points.length) return <p className="text-sm text-black/50">No specific items this period.</p>;
  return (
    <ul className="space-y-1.5 text-sm text-black/80">
      {points.map((p, i) => <li key={i} className="flex gap-2"><span className="text-black/30">•</span><span>{p}</span></li>)}
    </ul>
  );
}

/** In/out-of-range flag for lab rows. */
export function Flag({ ok }: { ok: boolean }) {
  return (
    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${ok ? "bg-[#0FA396]/10 text-[#0F7A70]" : "bg-[#CC8400]/10 text-[#8F5C00]"}`}>
      {ok ? "IN RANGE" : "REVIEW"}
    </span>
  );
}

/* ═══════════════ v1.9 — professional report furniture ═══════════════ */

/** Australian date formatting — DD/MM/YYYY, always, in every report. */
export const auDate = (iso: string | Date) =>
  new Date(iso).toLocaleDateString("en-AU", { day: "2-digit", month: "2-digit", year: "numeric" });
export const auDateLong = (iso: string | Date) =>
  new Date(iso).toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric" });

/**
 * Cover page — the professional first impression. Patient identity block,
 * report title, period, provenance, and the disclaimer Australian clinicians
 * need up front: patient-recorded data, capillary readings, not a lab report.
 */
export function CoverPage({ title, audience, period, patient }: {
  title: string; audience: string; period: string;
  patient: { name: string; diabetes: string; targets: string; team: string };
}) {
  return (
    <div className="report-cover flex min-h-[240mm] flex-col print:break-after-page">
      <div className="border-b-4 border-teal-700 pb-4">
        <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-teal-700">GlucoTrack · Diabetes self-monitoring record</div>
        <h1 className="mt-3 text-3xl font-bold text-black">{title}</h1>
        <div className="mt-1 text-sm text-black/60">Prepared for {audience} · {period}</div>
      </div>
      <table className="mt-8 w-full text-sm">
        <tbody>
          {([
            ["Patient", patient.name],
            ["Condition", patient.diabetes],
            ["Agreed glucose target", patient.targets],
            ["Care team", patient.team],
            ["Report generated", auDateLong(new Date())],
            ["Data source", "Patient-recorded (GlucoTrack app) — capillary BGM readings"]
          ] as [string, string][]).map(([k, v]) => (
            <tr key={k} className="border-b border-black/10">
              <td className="w-44 py-2.5 text-[10px] font-semibold uppercase tracking-wider text-black/45">{k}</td>
              <td className="py-2.5 font-medium">{v}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-auto rounded border border-black/15 bg-black/[0.03] p-4 text-[11px] leading-relaxed text-black/60">
        <strong>For the reviewing clinician:</strong> figures in this document are computed from
        self-monitored data and are indicative, not diagnostic. Estimated HbA1c is derived from
        mean glucose (ADAG) and should be confirmed against laboratory results. All glucose values
        in mmol/L; dates DD/MM/YYYY. Nothing in this report constitutes a treatment recommendation.
      </div>
    </div>
  );
}

/** Executive summary — the paragraph a busy GP reads first (and maybe only). */
export function ExecutiveSummary({ text }: { text: string }) {
  return (
    <div className="mb-5 rounded border-l-4 border-teal-700 bg-teal-700/[0.06] p-4">
      <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-teal-800">Executive summary</div>
      <p className="text-[13px] leading-relaxed text-black/85">{text}</p>
    </div>
  );
}

/** Trend analysis table: metric, previous, current, direction, reading. */
export function TrendTable({ rows }: { rows: { label: string; prev: string; now: string; better: boolean | null; note: string }[] }) {
  return (
    <table className="w-full text-[13px]">
      <thead><tr className="border-b-2 border-black/20 text-left text-[10px] uppercase tracking-wider text-black/45">
        <th className="py-1.5">Measure</th><th className="text-right">Previous</th><th className="text-right">Current</th><th className="pl-3">Assessment</th>
      </tr></thead>
      <tbody>{rows.map(r => (
        <tr key={r.label} className="border-b border-black/8">
          <td className="py-2 font-medium">{r.label}</td>
          <td className="text-right tabular-nums">{r.prev}</td>
          <td className="text-right tabular-nums font-semibold">
            {r.now}{r.better !== null && <span className={r.better ? "text-emerald-700" : "text-amber-700"}> {r.better ? "▲" : "▼"}</span>}
          </td>
          <td className="pl-3 text-black/60">{r.note}</td>
        </tr>
      ))}</tbody>
    </table>
  );
}

/**
 * Notes: ruled space for the clinician's pen, and the patient's own words
 * (typed in-app, printed verbatim). The patient's voice belongs in the file.
 */
export function NotesBlock({ patientNote, onPatientNote }: { patientNote: string; onPatientNote: (v: string) => void }) {
  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 print:grid-cols-2">
      <div>
        <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-black/45">Patient notes</div>
        <textarea value={patientNote} onChange={e => onPatientNote(e.target.value)}
          placeholder="Anything you want your doctor to know — symptoms, questions, how you've been feeling…"
          className="h-28 w-full resize-none rounded border border-black/15 bg-transparent p-2.5 text-[13px] leading-relaxed text-black outline-none placeholder:text-black/30 print:hidden" />
        <p className="hidden whitespace-pre-wrap text-[13px] leading-relaxed print:block">
          {patientNote || "—"}
        </p>
      </div>
      <div>
        <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-black/45">Clinician notes</div>
        <div aria-hidden className="space-y-5 pt-2">
          {[0, 1, 2, 3].map(i => <div key={i} className="border-b border-black/20" />)}
        </div>
      </div>
    </div>
  );
}

/** HbA1c shown the way Australian labs report it: % and mmol/mol together. */
export function dualA1c(pct: number): string {
  return `${pct.toFixed(1)}% (${Math.round((pct - 2.15) * 10.929)} mmol/mol)`;
}

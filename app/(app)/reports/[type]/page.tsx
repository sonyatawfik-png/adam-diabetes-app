"use client";
/**
 * The report engine's page: ten professional reports from one composition
 * layer. Each report = a config (title, window, summary sentence, discussion
 * scope) + a layout function assembling shared blocks. All numbers come from
 * lib/reports/data.ts; nothing is computed here.
 */
import { Discussion, Flag, PAPER, PaperChart, Section, StatTable, Summary } from "@/components/reports/blocks";
import { TrendTable, auDate, dualA1c } from "@/components/reports/blocks";
import { ReportShell } from "@/components/reports/shell";
import {
  dailyAverages, discussionPoints, glucoseStats, monthlyAverages, reportBundle, windowLabel
} from "@/lib/reports/data";
import { toDisplay, unitLabel } from "@/lib/medical";
import { useDB, type DB } from "@/lib/store";
import { projectedUsage, stockOf, usagePerDay } from "@/lib/inventory";
import { notFound, useParams } from "next/navigation";
import {
  Bar, BarChart, CartesianGrid, Line, LineChart, ReferenceArea, ReferenceLine,
  Scatter, ScatterChart, XAxis, YAxis, ZAxis
} from "recharts";

/* ── Small chart presets on the paper palette ─────────────────────────── */

/** Daily/monthly average line with the target band behind it. */
function AvgChart({ data, xKey, lo, hi }: { data: any[]; xKey: string; lo: number; hi: number }) {
  return (
    <PaperChart>
      <LineChart data={data} margin={{ top: 6, right: 6, bottom: 0, left: -20 }}>
        <CartesianGrid stroke={PAPER.grid} vertical={false} />
        <XAxis dataKey={xKey} tick={{ fill: PAPER.mute, fontSize: 10 }} tickLine={false} axisLine={false} interval="preserveStartEnd" />
        <YAxis domain={["auto", "auto"]} tick={{ fill: PAPER.mute, fontSize: 10 }} tickLine={false} axisLine={false} />
        <ReferenceArea y1={lo} y2={hi} fill={PAPER.accent} fillOpacity={0.08} />
        <Line type="monotone" dataKey="avg" stroke={PAPER.accent} strokeWidth={2} dot={{ r: 2.5, fill: PAPER.accent }} isAnimationActive={false} />
      </LineChart>
    </PaperChart>
  );
}

/** Modal-day scatter — the endocrinologist's favourite view. */
function ModalDay({ db, days }: { db: DB; days: number }) {
  const s = db.settings;
  const pts = glucoseStats(db, days).readings.map(r => {
    const d = new Date(r.takenAt);
    return { h: d.getHours() + d.getMinutes() / 60, v: r.mmol,
      band: r.mmol < s.targetLow ? "low" : r.mmol > s.targetHigh ? "high" : "in" };
  });
  return (
    <PaperChart>
      <ScatterChart margin={{ top: 6, right: 6, bottom: 0, left: -20 }}>
        <CartesianGrid stroke={PAPER.grid} />
        <XAxis type="number" dataKey="h" domain={[0, 24]} ticks={[0, 6, 12, 18, 24]}
          tickFormatter={h => `${h}:00`} tick={{ fill: PAPER.mute, fontSize: 10 }} tickLine={false} axisLine={false} />
        <YAxis type="number" dataKey="v" domain={["auto", "auto"]} tick={{ fill: PAPER.mute, fontSize: 10 }} tickLine={false} axisLine={false} />
        <ZAxis range={[45, 45]} />
        <ReferenceArea y1={s.targetLow} y2={s.targetHigh} fill={PAPER.accent} fillOpacity={0.08} />
        <Scatter data={pts.filter(p => p.band === "in")} fill={PAPER.accent} isAnimationActive={false} />
        <Scatter data={pts.filter(p => p.band === "high")} fill={PAPER.high} shape="triangle" isAnimationActive={false} />
        <Scatter data={pts.filter(p => p.band === "low")} fill={PAPER.low} shape="diamond" isAnimationActive={false} />
      </ScatterChart>
    </PaperChart>
  );
}

/** Printable time-in-range bar with legend. */
function TirRow({ t }: { t: { below: number; inRange: number; above: number } }) {
  return (
    <div>
      <div className="flex h-3 w-full overflow-hidden rounded-full bg-black/5">
        {t.below > 0 && <div style={{ width: `${t.below}%`, background: PAPER.low }} />}
        <div style={{ width: `${t.inRange}%`, background: PAPER.accent }} />
        {t.above > 0 && <div style={{ width: `${t.above}%`, background: PAPER.high }} />}
      </div>
      <div className="mt-1 flex justify-between text-[11px] tabular-nums text-black/50">
        <span>{t.below}% below</span><span>{t.inRange}% in range</span><span>{t.above}% above</span>
      </div>
    </div>
  );
}

/* ── The ten reports ──────────────────────────────────────────────────── */

type Cfg = { title: string; days: number; scope: Parameters<typeof discussionPoints>[1];
  audience: string;
  summary: (db: DB) => string;
  /** The paragraph a busy clinician reads first — honest, quantitative, one breath. */
  executive: (db: DB) => string;
  body: (db: DB) => React.ReactNode };

/**
 * Trend analysis shared by the clinical reports: current fortnight vs the
 * previous one, each row with a plain assessment. "Better" is judged per
 * metric direction (TIR up = good; lows down = good), never assumed.
 */
function trendRows(db: DB) {
  const cur = glucoseStats(db, 14);
  const prev = glucoseStats(db, 28, 14);
  const rows: { label: string; prev: string; now: string; better: boolean | null; note: string }[] = [];
  if (prev.count >= 8 && cur.count >= 8) {
    rows.push({ label: "Time in target range", prev: `${prev.tir.inRange}%`, now: `${cur.tir.inRange}%`,
      better: cur.tir.inRange >= prev.tir.inRange,
      note: cur.tir.inRange >= prev.tir.inRange ? "Improving or holding" : "Softened — pattern worth reviewing" });
    rows.push({ label: "Mean glucose (mmol/L)", prev: prev.avg.toFixed(1), now: cur.avg.toFixed(1),
      better: cur.avg <= prev.avg,
      note: Math.abs(cur.avg - prev.avg) < 0.3 ? "Stable" : cur.avg < prev.avg ? "Trending down" : "Trending up" });
    rows.push({ label: "Low events (< target)", prev: String(prev.lows.length), now: String(cur.lows.length),
      better: cur.lows.length <= prev.lows.length,
      note: cur.lows.length === 0 ? "None this fortnight" : "Timing detailed under Lows" });
    rows.push({ label: "Glycaemic variability (CV)", prev: `${prev.cv}%`, now: `${cur.cv}%`,
      better: cur.cv <= prev.cv,
      note: cur.cv <= 36 ? "Within the ≤36% consensus guide" : "Above the 36% consensus guide" });
  }
  return rows;
}

/** Medication compliance rows — logging-based, and labelled as such. */
function complianceRows(db: DB): [string, string][] {
  const b = reportBundle(db);
  return [
    ["Expected insulin doses (7 days)", String(b.compliance.expected)],
    ["Doses logged", String(b.compliance.logged)],
    ["Logging adherence", `${b.compliance.pct}% — reflects recording, not necessarily administration`]
  ];
}

/** Shared glucose stat rows so GP / weekly / monthly / yearly agree on wording. */
function coreRows(db: DB, days: number): [string, string][] {
  const g = glucoseStats(db, days); const u = db.settings.unit;
  return [
    [`Readings (${g.perDay}/day)`, String(g.count)],
    [`Mean glucose (${unitLabel(u)})`, `${toDisplay(g.avg, u)} ± ${toDisplay(g.sd, u)}`],
    ["Coefficient of variation", `${g.cv}%${g.cv > 36 ? " — above 36% guide" : ""}`],
    ["GMI (estimate)", g.gmi !== null ? `${g.gmi}%` : "—"],
    ["Low events", String(g.lows.length)]
  ];
}

const REPORTS: Record<string, Cfg> = {
  gp: {
    title: "GP Summary", days: 14, scope: "all",
    audience: "Adam\u2019s general practitioner",
    executive: (db) => { const g = glucoseStats(db, 14); const b = reportBundle(db);
      return `Self-monitored control over the fortnight: mean ${g.avg} mmol/L, ${g.tir.inRange}% time in the agreed range (${db.settings.targetLow.toFixed(1)}\u2013${db.settings.targetHigh.toFixed(1)} mmol/L), ${g.lows.length} low event${g.lows.length === 1 ? "" : "s"}, estimated HbA1c ${g.gmi !== null ? dualA1c(g.gmi) : "not yet computable"}. Insulin logging adherence ${b.compliance.pct}%. Weight ${b.weight.latest ?? "\u2014"} kg${b.weight.kgPerWeek !== null ? ` and trending ${b.weight.kgPerWeek <= 0 ? "down" : "up"}` : ""}; latest home BP ${b.bp.sys}/${b.bp.dia} mmHg.`; },
    summary: (db) => {
      const g = glucoseStats(db, 14); const b = reportBundle(db);
      return `Over 14 days: ${g.count} readings, mean ${g.avg} mmol/L (GMI ${g.gmi ?? "—"}%), ${g.tir.inRange}% time in range, ${g.lows.length} low event${g.lows.length === 1 ? "" : "s"}. Weight ${b.weight.latest ?? "—"} kg, recent BP ${b.bp.sys}/${b.bp.dia}. Doses logged: ${b.compliance.pct}%.`;
    },
    body: (db) => {
      const b = reportBundle(db); const g = b.stats14;
      return (<>
        <Section title="Summary"><Summary text={REPORTS.gp.summary(db)} /></Section>
        <Section title="Glucose statistics"><StatTable rows={coreRows(db, 14)} /></Section>
        <Section title="Time in range · 14 days"><TirRow t={g.tir} /></Section>
        <Section title="Daily averages"><AvgChart data={dailyAverages(db, 14)} xKey="d" lo={db.settings.targetLow} hi={db.settings.targetHigh} /></Section>
        <Section title="Vitals">
          <StatTable rows={[
            ["Weight", b.weight.latest ? `${b.weight.latest} kg (${b.weight.kgPerWeek ?? 0} kg/wk trend)` : "—"],
            ["BMI", b.bmi ? `${b.bmi.value} — ${b.bmi.band}` : "—"],
            ["Blood pressure (mean of last 4)", `${b.bp.sys}/${b.bp.dia} mmHg`]
          ]} />
        </Section>
        <Section title="Current medications">
          <StatTable rows={db.meds.map(m => [
            `${m.name} ${m.strength}`,
            m.schedule === "weekly" ? "Weekly" : (m.schedule as string[]).join(", ")
          ] as [string, string])} />
        </Section>
        <Section title="For discussion"><Discussion points={discussionPoints(db, "all")} /></Section>
      </>);
    }
  },

  endocrinologist: {
    title: "Endocrinologist Report", days: 90, scope: "glucose",
    audience: "the treating endocrinologist",
    executive: (db) => { const g = glucoseStats(db, 28); 
      return `28-day dataset: n=${g.count} capillary readings (${g.perDay}/day). Mean ${g.avg} \u00b1 ${g.sd.toFixed(1)} mmol/L, CV ${g.cv}%${g.cv > 36 ? " (above 36% consensus target)" : ""}, TIR ${g.tir.inRange}% / below ${g.tir.below}% / above ${g.tir.above}%. GMI ${g.gmi !== null ? dualA1c(g.gmi) : "\u2014"}. Basal-bolus regimen with weekly semaglutide; dose totals and timing distribution follow.`; },
    summary: (db) => {
      const g = glucoseStats(db, 30); const b = reportBundle(db);
      return `30-day mean ${g.avg} mmol/L (SD ${g.sd}, CV ${g.cv}%), GMI ${g.gmi ?? "—"}%, estimated HbA1c ${b.eHba1c ?? "—"}%. TIR ${g.tir.inRange}%. ${g.lows.length} hypo event${g.lows.length === 1 ? "" : "s"} in 30 days. Total insulin last 14 days: ${b.insulin14.reduce((a, d) => a + d.units, 0).toFixed(0)}u.`;
    },
    body: (db) => {
      const b = reportBundle(db);
      return (<>
        <Section title="Summary"><Summary text={REPORTS.endocrinologist.summary(db)} /></Section>
        <Section title="Glycaemic statistics · 30 days"><StatTable rows={[
          ...coreRows(db, 30),
          ["Estimated HbA1c (ADAG)", b.eHba1c !== null ? `${b.eHba1c}%` : "—"],
          ["Last laboratory HbA1c", b.hba1cHistory.length ? `${b.hba1cHistory[b.hba1cHistory.length - 1].value}% (${new Date(b.hba1cHistory[b.hba1cHistory.length - 1].at).toLocaleDateString()})` : "—"]
        ]} /></Section>
        <Section title="Readings by time of day · 30 days"><ModalDay db={db} days={30} /></Section>
        <Section title="Time in range · 30 days"><TirRow t={b.stats30.tir} /></Section>
        <Section title="HbA1c trajectory">
          <PaperChart height={170}>
            <LineChart data={b.hba1cHistory.map(l => ({ d: new Date(l.at).toLocaleDateString([], { month: "short", year: "2-digit" }), v: l.value }))}
              margin={{ top: 6, right: 6, bottom: 0, left: -24 }}>
              <CartesianGrid stroke={PAPER.grid} vertical={false} />
              <XAxis dataKey="d" tick={{ fill: PAPER.mute, fontSize: 10 }} tickLine={false} axisLine={false} />
              <YAxis domain={[5, 10]} tick={{ fill: PAPER.mute, fontSize: 10 }} tickLine={false} axisLine={false} />
              <ReferenceLine y={7} stroke={PAPER.mute} strokeDasharray="5 4" />
              <Line dataKey="v" stroke={PAPER.data} strokeWidth={2} dot={{ r: 3, fill: PAPER.data }} isAnimationActive={false} />
            </LineChart>
          </PaperChart>
        </Section>
        <Section title="Hypoglycaemic events · 30 days">
          {b.stats30.lows.length === 0 ? <Summary text="No readings below target this period." /> :
            <StatTable rows={b.stats30.lows.map(l => [
              new Date(l.takenAt).toLocaleString([], { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }),
              `${toDisplay(l.mmol, db.settings.unit)} ${unitLabel(db.settings.unit)} · ${l.context.replace("_", "-")}`
            ] as [string, string])} />}
        </Section>
        <Section title="Trend analysis — fortnight on fortnight">
          {trendRows(db).length ? <TrendTable rows={trendRows(db)} />
            : <p className="text-[13px] text-black/50">Trend comparison appears once two fortnights of data exist.</p>}
        </Section>
        <Section title="Medication compliance"><StatTable rows={complianceRows(db)} /></Section>
        <Section title="For discussion"><Discussion points={discussionPoints(db, "glucose")} /></Section>
      </>);
    }
  },

  weekly: {
    title: "Weekly Report", days: 7, scope: "glucose",
    audience: "Adam and his care team",
    executive: (db) => { const g = glucoseStats(db, 7);
      return `This week: ${g.count} readings, mean ${g.avg} mmol/L, ${g.tir.inRange}% in range, ${g.lows.length} low${g.lows.length === 1 ? "" : "s"}.`; },
    summary: (db) => {
      const g = glucoseStats(db, 7); const b = reportBundle(db);
      const t = b.wow.find(w => w.label === "Time in your zone");
      return `This week: mean ${g.avg} mmol/L, TIR ${g.tir.inRange}% (${t && t.delta !== 0 ? `${t.delta > 0 ? "+" : ""}${t.delta}% vs last week` : "steady"}), ${g.lows.length} low${g.lows.length === 1 ? "" : "s"}. Doses logged ${b.compliance.pct}%.`;
    },
    body: (db) => {
      const b = reportBundle(db);
      return (<>
        <Section title="Summary"><Summary text={REPORTS.weekly.summary(db)} /></Section>
        <Section title="Statistics · 7 days"><StatTable rows={coreRows(db, 7)} /></Section>
        <Section title="Time in range"><TirRow t={b.stats7.tir} /></Section>
        <Section title="Daily averages"><AvgChart data={dailyAverages(db, 7)} xKey="d" lo={db.settings.targetLow} hi={db.settings.targetHigh} /></Section>
        <Section title="Week over week">
          <StatTable rows={b.wow.map(w => [w.label, `${w.prev} → ${w.now} (${w.delta > 0 ? "+" : ""}${w.delta}${w.unit})`] as [string, string])} />
        </Section>
        <Section title="For discussion"><Discussion points={discussionPoints(db, "glucose")} /></Section>
      </>);
    }
  },

  monthly: {
    title: "Monthly Report", days: 30, scope: "all",
    audience: "Adam and his care team",
    executive: (db) => { const g = glucoseStats(db, 30);
      return `This month: ${g.count} readings, mean ${g.avg} mmol/L, ${g.tir.inRange}% in range, estimated HbA1c ${g.gmi !== null ? dualA1c(g.gmi) : "\u2014"}.`; },
    summary: (db) => {
      const g = glucoseStats(db, 30); const b = reportBundle(db);
      return `30 days: mean ${g.avg} mmol/L (GMI ${g.gmi ?? "—"}%), TIR ${g.tir.inRange}%, ${g.lows.length} low events. Weight trend ${b.weight.kgPerWeek ?? 0} kg/week; doses logged ${b.compliance.pct}%.`;
    },
    body: (db) => {
      const b = reportBundle(db);
      return (<>
        <Section title="Summary"><Summary text={REPORTS.monthly.summary(db)} /></Section>
        <Section title="Statistics · 30 days"><StatTable rows={coreRows(db, 30)} /></Section>
        <Section title="Time in range"><TirRow t={b.stats30.tir} /></Section>
        <Section title="Daily averages"><AvgChart data={dailyAverages(db, 30)} xKey="d" lo={db.settings.targetLow} hi={db.settings.targetHigh} /></Section>
        <Section title="Body">
          <StatTable rows={[
            ["Weight", b.weight.latest ? `${b.weight.latest} kg` : "—"],
            ["Weight trend", b.weight.kgPerWeek !== null ? `${b.weight.kgPerWeek} kg/week` : "—"],
            ["BMI", b.bmi ? `${b.bmi.value} — ${b.bmi.band}` : "—"],
            ["BP (mean of last 4)", `${b.bp.sys}/${b.bp.dia} mmHg`]
          ]} />
        </Section>
        <Section title="For discussion"><Discussion points={discussionPoints(db, "all")} /></Section>
      </>);
    }
  },

  yearly: {
    title: "Yearly Report", days: 365, scope: "all",
    audience: "Adam and his care team",
    executive: (db) => { const g = glucoseStats(db, 365);
      return `Year to date: ${g.count} readings on record; mean ${g.avg} mmol/L; ${g.tir.inRange}% of readings in the agreed range.`; },
    summary: (db) => {
      const b = reportBundle(db);
      const first = b.hba1cHistory[0], last = b.hba1cHistory[b.hba1cHistory.length - 1];
      return `Twelve-month view. HbA1c ${first ? `${first.value}% → ${last.value}%` : "history unavailable"}; current estimate ${b.eHba1c ?? "—"}%. ${b.stats365.count} readings on record.`;
    },
    body: (db) => {
      const b = reportBundle(db);
      return (<>
        <Section title="Summary"><Summary text={REPORTS.yearly.summary(db)} /></Section>
        <Section title="HbA1c across the year">
          <PaperChart height={180}>
            <LineChart data={b.hba1cHistory.map(l => ({ d: new Date(l.at).toLocaleDateString([], { month: "short" }), v: l.value }))}
              margin={{ top: 6, right: 6, bottom: 0, left: -24 }}>
              <CartesianGrid stroke={PAPER.grid} vertical={false} />
              <XAxis dataKey="d" tick={{ fill: PAPER.mute, fontSize: 10 }} tickLine={false} axisLine={false} />
              <YAxis domain={[5, 10]} tick={{ fill: PAPER.mute, fontSize: 10 }} tickLine={false} axisLine={false} />
              <ReferenceLine y={7} stroke={PAPER.mute} strokeDasharray="5 4" />
              <Line dataKey="v" stroke={PAPER.data} strokeWidth={2} dot={{ r: 3.5, fill: PAPER.data }} isAnimationActive={false} />
            </LineChart>
          </PaperChart>
        </Section>
        <Section title="Monthly glucose averages"><AvgChart data={monthlyAverages(db)} xKey="m" lo={db.settings.targetLow} hi={db.settings.targetHigh} /></Section>
        <Section title="Screenings this year">
          <StatTable rows={[
            ["Last HbA1c draw", new Date(db.screenings.hba1cAt).toLocaleDateString()],
            ["Last eye check", new Date(db.screenings.eyeCheckAt).toLocaleDateString()],
            ["Last foot check", new Date(db.screenings.footCheckAt).toLocaleDateString()]
          ]} />
        </Section>
        <Section title="For discussion"><Discussion points={discussionPoints(db, "all")} /></Section>
      </>);
    }
  },

  medications: {
    title: "Medication Report", days: 14, scope: "meds",
    audience: "the reviewing clinician or pharmacist",
    executive: (db) => { const b = reportBundle(db);
      return `Current regimen: ${db.meds.length} active medications (${db.meds.filter(m => m.isInsulin).length} insulin). Insulin logging adherence ${b.compliance.pct}% over 7 days. Stock, usage rates, projected annual cost and refill history follow \u2014 insulin usage is measured from logged doses; tablet usage is estimated from the schedule.`; },
    summary: (db) => {
      const b = reportBundle(db);
      return `${db.meds.length} active medications. ${b.compliance.pct}% of expected insulin doses logged over 7 days (${b.compliance.logged}/${b.compliance.expected}). Total insulin last 14 days: ${b.insulin14.reduce((a, d) => a + d.units, 0).toFixed(0)} units.`;
    },
    body: (db) => {
      const b = reportBundle(db);
      return (<>
        <Section title="Summary"><Summary text={REPORTS.medications.summary(db)} /></Section>
        <Section title="Current medications">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-[10px] uppercase tracking-wider text-black/40">
              <th className="py-1">Medication</th><th>Schedule</th><th className="text-right">Refill</th></tr></thead>
            <tbody>{db.meds.map(m => (
              <tr key={m.id} className="border-b border-black/5">
                <td className="py-1.5 font-medium">{m.name} <span className="font-normal text-black/50">{m.strength}</span></td>
                <td className="capitalize text-black/70">{m.schedule === "weekly" ? "Weekly" : (m.schedule as string[]).join(", ")}
                  {m.courseEndsAt && <span className="text-black/40"> · course ends {new Date(m.courseEndsAt).toLocaleDateString()}</span>}</td>
                <td className="text-right tabular-nums">{m.refillDays}d</td>
              </tr>))}</tbody>
          </table>
        </Section>
        <Section title="Daily insulin totals · 14 days">
          <PaperChart height={170}>
            <BarChart data={b.insulin14.map(d => ({ d: new Date(d.date).getDate(), units: d.units }))} margin={{ top: 6, right: 6, bottom: 0, left: -24 }}>
              <CartesianGrid stroke={PAPER.grid} vertical={false} />
              <XAxis dataKey="d" tick={{ fill: PAPER.mute, fontSize: 10 }} tickLine={false} axisLine={false} />
              <YAxis tick={{ fill: PAPER.mute, fontSize: 10 }} tickLine={false} axisLine={false} />
              <Bar dataKey="units" fill={PAPER.accent} radius={[3, 3, 0, 0]} isAnimationActive={false} />
            </BarChart>
          </PaperChart>
        </Section>
        <Section title="Logging"><StatTable rows={[
          ["Expected insulin doses (7 days)", String(b.compliance.expected)],
          ["Doses logged", String(b.compliance.logged)],
          ["Logging rate", `${b.compliance.pct}%`]
        ]} /></Section>
        <Section title="Stock on hand">
          <StatTable rows={db.meds.filter(m => m.inventory).map(m => {
            const s = stockOf(m, db)!;
            return [m.name,
              s.status === "expired" ? "EXPIRED — replace before use"
              : `${s.current} ${s.unitLabel}${s.daysLeft !== null ? ` · ~${s.daysLeft} days${s.usageIsEstimate ? " (est.)" : ""}` : ""}`
            ] as [string, string];
          })} />
        </Section>
        <Section title="Usage & projected cost">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-[10px] uppercase tracking-wider text-black/40">
              <th className="py-1">Medication</th><th className="text-right">Per day</th>
              <th className="text-right">Monthly</th><th className="text-right">Annual</th>
              <th className="text-right">Cost / yr</th></tr></thead>
            <tbody>{db.meds.filter(m => m.inventory).map(m => {
              const u = usagePerDay(m, db); const mo = projectedUsage(m, db, 30); const yr = projectedUsage(m, db, 365);
              return (
                <tr key={m.id} className="border-b border-black/5">
                  <td className="py-1.5 font-medium">{m.name}{u.estimate && <span className="text-black/40"> *</span>}</td>
                  <td className="text-right tabular-nums">{u.perDay.toFixed(1)}</td>
                  <td className="text-right tabular-nums">{mo.qty} {m.inventory!.unitLabel}</td>
                  <td className="text-right tabular-nums">{yr.qty}</td>
                  <td className="text-right tabular-nums">{yr.cost != null ? `$${yr.cost.toFixed(0)}` : "—"}</td>
                </tr>);
            })}</tbody>
          </table>
          <p className="mt-1.5 text-[11px] text-black/40">* estimated from the schedule; insulin usage comes from logged doses.</p>
        </Section>
        <Section title="Refill history">
          <StatTable rows={db.meds.flatMap(m => (m.inventory?.refills ?? []).map(r => ({ m, r })))
            .sort((a, b2) => b2.r.at.localeCompare(a.r.at)).slice(0, 12)
            .map(({ m, r }) => [
              `${m.name} — ${new Date(r.at).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" })}`,
              `${r.qty} ${m.inventory!.unitLabel}${r.cost != null ? ` · $${r.cost.toFixed(2)}` : ""}${r.batch ? ` · batch ${r.batch}` : ""}`
            ] as [string, string])} />
        </Section>
        <Section title="For discussion"><Discussion points={discussionPoints(db, "meds")} /></Section>
      </>);
    }
  },

  weight: {
    title: "Weight Report", days: 30, scope: "weight",
    audience: "Adam and his care team",
    executive: (db) => { const b = reportBundle(db);
      return b.weight.kgPerWeek !== null
        ? `Weight ${b.weight.latest ?? "\u2014"} kg, ${b.weight.kgPerWeek <= 0 ? "declining" : "rising"} at ${Math.abs(b.weight.kgPerWeek).toFixed(2)} kg/week over the recent trend \u2014 consistent with the post-surgical plan and GLP-1 therapy.`
        : `Weight ${b.weight.latest ?? "\u2014"} kg on record; trend appears with a few more entries.`; },
    summary: (db) => {
      const b = reportBundle(db);
      return `Current weight ${b.weight.latest ?? "—"} kg, trending ${b.weight.kgPerWeek ?? 0} kg/week over 30 days. BMI ${b.bmi?.value ?? "—"} (${b.bmi?.band.toLowerCase() ?? "—"}). Target ${db.settings.weightTargetKg} kg.`;
    },
    body: (db) => {
      const b = reportBundle(db);
      const pts = [...db.weights].sort((a, b2) => a.at.localeCompare(b2.at))
        .map(w => ({ d: new Date(w.at).toLocaleDateString([], { day: "numeric", month: "short" }), kg: w.kg }));
      const kgs = db.weights.map(w => w.kg);
      return (<>
        <Section title="Summary"><Summary text={REPORTS.weight.summary(db)} /></Section>
        <Section title="Trend">
          <PaperChart>
            <LineChart data={pts} margin={{ top: 6, right: 6, bottom: 0, left: -20 }}>
              <CartesianGrid stroke={PAPER.grid} vertical={false} />
              <XAxis dataKey="d" tick={{ fill: PAPER.mute, fontSize: 10 }} tickLine={false} axisLine={false} interval="preserveStartEnd" />
              <YAxis domain={["dataMin - 1", "dataMax + 1"]} tick={{ fill: PAPER.mute, fontSize: 10 }} tickLine={false} axisLine={false} />
              <ReferenceLine y={db.settings.weightTargetKg} stroke={PAPER.mute} strokeDasharray="5 4" />
              <Line dataKey="kg" stroke={PAPER.data} strokeWidth={2} dot={{ r: 2.5, fill: PAPER.data }} isAnimationActive={false} />
            </LineChart>
          </PaperChart>
        </Section>
        <Section title="Statistics"><StatTable rows={[
          ["Current", b.weight.latest ? `${b.weight.latest} kg` : "—"],
          ["Trend (least-squares)", b.weight.kgPerWeek !== null ? `${b.weight.kgPerWeek} kg/week` : "—"],
          ["Range on record", kgs.length ? `${Math.min(...kgs)} – ${Math.max(...kgs)} kg` : "—"],
          ["Distance to target", b.weight.latest ? `${(b.weight.latest - db.settings.weightTargetKg).toFixed(1)} kg` : "—"],
          ["BMI", b.bmi ? `${b.bmi.value} — ${b.bmi.band}` : "—"]
        ]} /></Section>
        <Section title="For discussion"><Discussion points={discussionPoints(db, "weight")} /></Section>
      </>);
    }
  },

  bp: {
    title: "Blood Pressure Report", days: 30, scope: "bp",
    audience: "Adam and his care team",
    executive: (db) => { const b = reportBundle(db);
      return `Most recent home blood pressure ${b.bp.sys}/${b.bp.dia} mmHg; series and trend follow. Home readings, standard cuff, seated.`; },
    summary: (db) => {
      const b = reportBundle(db);
      return `Mean of last four readings: ${b.bp.sys}/${b.bp.dia} mmHg${b.bp.dSys !== null ? ` (${b.bp.dSys > 0 ? "+" : ""}${b.bp.dSys}/${b.bp.dDia! > 0 ? "+" : ""}${b.bp.dDia} vs prior four)` : ""}. ${db.bps.length} measurements on record.`;
    },
    body: (db) => {
      const b = reportBundle(db);
      const pts = [...db.bps].sort((a, b2) => a.at.localeCompare(b2.at))
        .map(x => ({ d: new Date(x.at).toLocaleDateString([], { day: "numeric", month: "short" }), sys: x.sys, dia: x.dia }));
      const bands = { high: db.bps.filter(x => x.sys >= 140 || x.dia >= 90).length,
        elevated: db.bps.filter(x => (x.sys >= 130 || x.dia >= 85) && !(x.sys >= 140 || x.dia >= 90)).length };
      return (<>
        <Section title="Summary"><Summary text={REPORTS.bp.summary(db)} /></Section>
        <Section title="Systolic / diastolic">
          <PaperChart>
            <LineChart data={pts} margin={{ top: 6, right: 6, bottom: 0, left: -20 }}>
              <CartesianGrid stroke={PAPER.grid} vertical={false} />
              <XAxis dataKey="d" tick={{ fill: PAPER.mute, fontSize: 10 }} tickLine={false} axisLine={false} interval="preserveStartEnd" />
              <YAxis domain={[50, 160]} tick={{ fill: PAPER.mute, fontSize: 10 }} tickLine={false} axisLine={false} />
              <ReferenceArea y1={90} y2={130} fill={PAPER.accent} fillOpacity={0.08} />
              <Line dataKey="sys" stroke={PAPER.data} strokeWidth={2} dot={{ r: 2.5, fill: PAPER.data }} isAnimationActive={false} />
              <Line dataKey="dia" stroke={PAPER.data} strokeOpacity={0.45} strokeWidth={1.5} dot={{ r: 2, fill: PAPER.data, fillOpacity: 0.45 }} isAnimationActive={false} />
            </LineChart>
          </PaperChart>
        </Section>
        <Section title="Statistics"><StatTable rows={[
          ["Mean (last 4)", `${b.bp.sys}/${b.bp.dia} mmHg`],
          ["Change vs prior 4", b.bp.dSys !== null ? `${b.bp.dSys > 0 ? "+" : ""}${b.bp.dSys}/${b.bp.dDia! > 0 ? "+" : ""}${b.bp.dDia} mmHg` : "—"],
          ["Readings ≥140/90", String(bands.high)],
          ["Readings in elevated band", String(bands.elevated)],
          ["Total measurements", String(db.bps.length)]
        ]} /></Section>
        <Section title="For discussion"><Discussion points={discussionPoints(db, "bp")} /></Section>
      </>);
    }
  },

  "blood-tests": {
    title: "Blood Test Report", days: 365, scope: "labs",
    audience: "the ordering clinician",
    executive: (db) => `Laboratory results on record: ${db.labs.length}. The most recent panel and dates follow \u2014 useful for spotting anything due for repeat.`,
    summary: (db) => {
      const latest = [...db.labs].sort((a, b2) => b2.at.localeCompare(a.at))[0];
      return `${db.labs.length} results on record; most recent panel ${latest ? new Date(latest.at).toLocaleDateString() : "—"}. Flags mark values outside their reference range — for review, not diagnosis.`;
    },
    body: (db) => {
      const panel = [...db.labs].sort((a, b2) => b2.at.localeCompare(a.at));
      return (<>
        <Section title="Summary"><Summary text={REPORTS["blood-tests"].summary(db)} /></Section>
        <Section title="Results">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-[10px] uppercase tracking-wider text-black/40">
              <th className="py-1">Test</th><th>Date</th><th className="text-right">Result</th><th className="text-right">Reference</th><th /></tr></thead>
            <tbody>{panel.map(l => {
              const ok = !((l.refHigh !== undefined && l.value > l.refHigh) || (l.refLow !== undefined && l.value < l.refLow));
              return (
                <tr key={l.id} className="border-b border-black/5">
                  <td className="py-1.5 font-medium uppercase">{l.test}</td>
                  <td className="text-black/60">{new Date(l.at).toLocaleDateString([], { month: "short", year: "2-digit" })}</td>
                  <td className="text-right tabular-nums font-semibold">{l.value} <span className="font-normal text-black/50">{l.unit}</span></td>
                  <td className="text-right tabular-nums text-black/50">
                    {l.refLow !== undefined && l.refHigh !== undefined ? `${l.refLow}–${l.refHigh}` : l.refHigh !== undefined ? `< ${l.refHigh}` : `> ${l.refLow}`}
                  </td>
                  <td className="pl-2 text-right"><Flag ok={ok} /></td>
                </tr>);
            })}</tbody>
          </table>
        </Section>
        <Section title="For discussion"><Discussion points={discussionPoints(db, "labs")} /></Section>
      </>);
    }
  },

  hba1c: {
    title: "HbA1c Report", days: 365, scope: "glucose",
    audience: "the ordering clinician",
    executive: (db) => { const g = glucoseStats(db, 90);
      return `Laboratory HbA1c history alongside the app estimate: current estimate ${g.gmi !== null ? dualA1c(g.gmi) : "\u2014"} from ${g.count} readings over 90 days. Estimates are ADAG-derived and require laboratory confirmation.`; },
    summary: (db) => {
      const b = reportBundle(db);
      const first = b.hba1cHistory[0], last = b.hba1cHistory[b.hba1cHistory.length - 1];
      return `Laboratory HbA1c ${first ? `${first.value}% → ${last.value}% over ${Math.round((new Date(last.at).getTime() - new Date(first.at).getTime()) / 86400000 / 30)} months` : "unavailable"}. Current estimate from readings: ${b.eHba1c ?? "—"}% (GMI ${b.stats30.gmi ?? "—"}%).`;
    },
    body: (db) => {
      const b = reportBundle(db);
      return (<>
        <Section title="Summary"><Summary text={REPORTS.hba1c.summary(db)} /></Section>
        <Section title="Laboratory history">
          <PaperChart height={190}>
            <LineChart data={b.hba1cHistory.map(l => ({ d: new Date(l.at).toLocaleDateString([], { month: "short", year: "2-digit" }), v: l.value }))}
              margin={{ top: 6, right: 6, bottom: 0, left: -24 }}>
              <CartesianGrid stroke={PAPER.grid} vertical={false} />
              <XAxis dataKey="d" tick={{ fill: PAPER.mute, fontSize: 10 }} tickLine={false} axisLine={false} />
              <YAxis domain={[5, 10]} tick={{ fill: PAPER.mute, fontSize: 10 }} tickLine={false} axisLine={false} />
              <ReferenceLine y={7} stroke={PAPER.mute} strokeDasharray="5 4" label={{ value: "7.0%", fill: PAPER.mute, fontSize: 10, position: "right" }} />
              <Line dataKey="v" stroke={PAPER.data} strokeWidth={2.5} dot={{ r: 4, fill: PAPER.data }} isAnimationActive={false} />
            </LineChart>
          </PaperChart>
        </Section>
        <Section title="Lab vs estimate"><StatTable rows={[
          ...b.hba1cHistory.map(l => [`Lab — ${new Date(l.at).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" })}`, `${l.value}%`] as [string, string]),
          ["Estimated (ADAG, last 30 days)", b.eHba1c !== null ? `${b.eHba1c}%` : "needs 14+ days of readings"],
          ["GMI (last 30 days)", b.stats30.gmi !== null ? `${b.stats30.gmi}%` : "—"]
        ]} /></Section>
        <Section title="For discussion"><Discussion points={discussionPoints(db, "glucose")} /></Section>
      </>);
    }
  }  ,
  hospital: {
    title: "Hospital Summary", days: 14, scope: "all",
    audience: "admitting or treating hospital staff",
    executive: (db) => { const g = glucoseStats(db, 14); const b = reportBundle(db);
      return `Type 2 diabetes on basal-bolus insulin + weekly semaglutide, recently post-surgical. Fortnight: mean glucose ${g.avg} mmol/L, ${g.tir.inRange}% in agreed range (${db.settings.targetLow.toFixed(1)}\u2013${db.settings.targetHigh.toFixed(1)}), ${g.lows.length} documented low${g.lows.length === 1 ? "" : "s"}. Current medication chart, dose history and care team follow. Latest weight ${b.weight.latest ?? "\u2014"} kg; home BP ${b.bp.sys}/${b.bp.dia}.`; },
    summary: (db) => { const g = glucoseStats(db, 14);
      return `Hospital handover: regimen, 14-day control (mean ${g.avg} mmol/L, TIR ${g.tir.inRange}%), care team and contacts.`; },
    body: (db) => {
      const g = glucoseStats(db, 14);
      return (<>
        <Section title="Current medication chart">
          <StatTable rows={db.meds.map(m => [
            `${m.name} ${m.strength}`,
            m.schedule === "weekly" ? "Once weekly (subcut.)"
              : m.isInsulin ? `${(m.schedule as string[]).join(", ")} (subcut.)`
              : (m.schedule as string[]).join(", ")
          ] as [string, string])} />
        </Section>
        <Section title="Recent insulin doses (7 days)">
          <StatTable rows={[...db.doses].sort((a, b) => b.takenAt.localeCompare(a.takenAt)).slice(0, 10)
            .map(d => [`${auDate(d.takenAt)} ${new Date(d.takenAt).toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit" })}`,
              `${d.units}u ${d.brand}${d.site ? ` \u2014 ${d.site.replace(/-/g, " ")}` : ""}`] as [string, string])} />
        </Section>
        <Section title="Glycaemic status"><StatTable rows={coreRows(db, 14)} /></Section>
        <Section title="Recent lows">
          {g.lows.length === 0 ? <p className="text-[13px] text-black/60">No readings below target in the last 14 days.</p>
            : <StatTable rows={g.lows.slice(0, 6).map(l => [auDate(l.takenAt), `${l.mmol.toFixed(1)} mmol/L`] as [string, string])} />}
        </Section>
        <Section title="Care team & emergency contacts">
          <StatTable rows={[
            ...db.settings.careTeam.map(d => [d.name, `${d.role} \u00b7 ${d.phone}`] as [string, string]),
            ...db.settings.emergencyContacts.map(c => [`${c.name} (${c.relation})`, c.phone] as [string, string])
          ]} />
        </Section>
        <Section title="Medication compliance"><StatTable rows={complianceRows(db)} /></Section>
        <Section title="For discussion"><Discussion points={discussionPoints(db, "all")} /></Section>
      </>);
    }
  },
  emergency: {
    title: "Emergency Summary", days: 7, scope: "all",
    audience: "emergency and first-response staff",
    executive: (db) => { const latest = [...db.readings].sort((a, b) => b.takenAt.localeCompare(a.takenAt))[0];
      return `Type 2 diabetes on insulin (hypoglycaemia risk) and weekly semaglutide. Most recent glucose ${latest ? `${latest.mmol.toFixed(1)} mmol/L at ${new Date(latest.takenAt).toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit" })} ${auDate(latest.takenAt)}` : "not on record"}. Full regimen and contacts below \u2014 this page is designed to be read in under a minute.`; },
    summary: (db) => `Emergency card: insulin-treated type 2 diabetes; regimen and contacts for ${db.settings.name}.`,
    body: (db) => (<>
      <Section title="Medications (all current)">
        <StatTable rows={db.meds.map(m => [
          `${m.name} ${m.strength}`,
          m.isInsulin ? "INSULIN \u2014 " + (m.schedule === "weekly" ? "weekly" : (m.schedule as string[]).join(", "))
            : m.schedule === "weekly" ? "Weekly injection" : (m.schedule as string[]).join(", ")
        ] as [string, string])} />
      </Section>
      <Section title="Last 5 readings">
        <StatTable rows={[...db.readings].sort((a, b) => b.takenAt.localeCompare(a.takenAt)).slice(0, 5)
          .map(r => [`${auDate(r.takenAt)} ${new Date(r.takenAt).toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit" })}`,
            `${r.mmol.toFixed(1)} mmol/L`] as [string, string])} />
      </Section>
      <Section title="Contacts">
        <StatTable rows={[
          ...db.settings.emergencyContacts.map(c => [`${c.name} (${c.relation})`, c.phone] as [string, string]),
          ...db.settings.careTeam.map(d => [`${d.name} (${d.role})`, d.phone] as [string, string])
        ]} />
      </Section>
      <Section title="For responders">
        <p className="text-[13px] leading-relaxed text-black/70">
          Insulin-treated \u2014 consider hypoglycaemia in any altered consciousness. Patient
          normally treats lows per their care plan (fast-acting glucose, recheck 15 min).
          Recently post-abdominal-surgery. No known drug allergies recorded in this app.
        </p>
      </Section>
    </>)
  }
};

export default function ReportPage() {
  const { type } = useParams<{ type: string }>();
  const db = useDB();
  const cfg = REPORTS[type];
  if (!cfg) notFound();
  return (
    <ReportShell title={cfg.title} windowLabel={windowLabel(cfg.days)} audience={cfg.audience}
      executive={cfg.executive(db)} reportKey={type}
      summaryText={`${cfg.title} — ${cfg.summary(db)}`}>
      {cfg.body(db)}
    </ReportShell>
  );
}

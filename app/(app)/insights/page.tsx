"use client";
/**
 * Insights — every automatic calculation on one screen.
 * All numbers come from lib/intelligence/metrics.ts; nothing is computed
 * in the view, so this page can never disagree with the Dashboard or the
 * alerts that fired from the same data.
 */
import { PageHeader } from "@/components/app/page-header";
import { TirBar } from "@/components/app/tir-bar";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { ChartTooltip, useChartPalette } from "@/components/charts/chart-frame";
import { useInsights } from "@/lib/intelligence/use-insights";
import {
  bmi, bpTrend, dailyInsulinTotals, estimatedHba1c, medicationCompliance,
  monthlyAverage, tir, weekOverWeek, weeklyAverage, weightTrend
} from "@/lib/intelligence/metrics";
import { gmi, toDisplay, unitLabel } from "@/lib/medical";
import { useDB } from "@/lib/store";
import { cn } from "@/lib/cn";
import { StatCard } from "@/components/app/stat-card";
import { ArrowDownRight, ArrowUpRight, Minus, Sparkles } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export default function InsightsScreen() {
  const db = useDB();
  const p = useChartPalette();
  const s = db.settings;
  const insights = useInsights();
  const positives = insights.filter(i => i.severity === "positive");

  const wk = weeklyAverage(db), mo = monthlyAverage(db);
  const hba1c = estimatedHba1c(db);
  const t = tir(db, 14);
  const mc = medicationCompliance(db);
  const wt = weightTrend(db);
  const bp = bpTrend(db);
  const body = bmi(db);
  const insulin = dailyInsulinTotals(db, 14).map(d => ({
    d: new Date(d.date).toLocaleDateString([], { day: "numeric" }), units: d.units
  }));
  const wow = weekOverWeek(db);

  return (
    <div className="space-y-5">
      <PageHeader title="Insights" back={false} sub="Your log, doing the maths for you" />

      {/* Improvements first: what got better this week */}
      {positives.length > 0 && (
        <Card className="ring-1 ring-inrange/25 animate-rise">
          <CardHeader className="flex items-center gap-1.5 text-inrange">
            <Sparkles className="h-3.5 w-3.5" /> Improvements
          </CardHeader>
          <ul>
            {positives.map((i, idx) => (
              <li key={i.id} className={cn("px-5 py-3", idx > 0 && "hairline-t")}>
                <div className="text-sm font-semibold">{i.title}</div>
                <div className="text-xs text-mute">{i.body}</div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {/* Glucose block */}
      <section className="animate-rise" style={{ animationDelay: "40ms" }}>
        <h2 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wider text-mute">Glucose</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatCard label="Typical reading · week" value={toDisplay(wk, s.unit)} unit={unitLabel(s.unit)} />
          <StatCard label="Typical reading · month" value={toDisplay(mo, s.unit)} unit={unitLabel(s.unit)} />
          <StatCard label="Estimated HbA1c" value={hba1c !== null ? `${hba1c}%` : "—"}
            caption={hba1c !== null ? "the number your doctor tracks — this is an estimate, not a lab test" : "appears after two weeks of readings"} />
          <StatCard label="Doses logged · 7d" value={`${mc.pct}%`} caption={`${mc.logged} of ${mc.expected} expected`} />
        </div>
        <Card className="mt-3"><CardBody>
          <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-mute">Time in your zone · 14 days</div>
          <TirBar {...t} />
        </CardBody></Card>
      </section>

      {/* Week over week */}
      <section className="animate-rise" style={{ animationDelay: "80ms" }}>
        <h2 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wider text-mute">This week vs last</h2>
        <Card>
          {wow.map((d, i) => {
            const improved = d.goodWhen === "up" ? d.delta > 0 : d.delta < 0;
            const flat = d.delta === 0;
            const Arrow = flat ? Minus : d.delta > 0 ? ArrowUpRight : ArrowDownRight;
            return (
              <div key={d.label} className={cn("flex items-center gap-3 px-5 py-3", i > 0 && "hairline-t")}>
                <span className="flex-1 text-sm">{d.label}</span>
                <span className="tabular text-sm text-mute">{d.prev} → <span className="font-semibold text-ink">{d.now}</span></span>
                <span className={cn("flex items-center gap-0.5 rounded-full px-2 py-0.5 text-xs font-bold tabular",
                  flat ? "text-mute" : improved ? "bg-inrange/15 text-inrange" : "bg-high/15 text-high")}>
                  <Arrow className="h-3.5 w-3.5" aria-hidden />
                  {d.delta > 0 ? "+" : ""}{d.delta}{d.unit}
                </span>
              </div>
            );
          })}
        </Card>
      </section>

      {/* Body block */}
      <section className="animate-rise" style={{ animationDelay: "120ms" }}>
        <h2 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wider text-mute">Body</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatCard label="Weight trend" value={wt.kgPerWeek !== null ? `${wt.kgPerWeek > 0 ? "+" : ""}${wt.kgPerWeek}` : "—"}
            unit="kg/wk" caption={wt.latest ? `Currently ${wt.latest} kg` : undefined}
            tone={wt.kgPerWeek !== null && wt.kgPerWeek < 0 ? "text-inrange" : undefined} />
          <StatCard label="BMI" value={body ? String(body.value) : "—"} caption={body?.band} />
          <StatCard label="Blood pressure" value={bp.sys ? `${bp.sys}/${bp.dia}` : "—"} caption="mean of last 4" />
          <StatCard label="BP change" value={bp.dSys !== null ? `${bp.dSys > 0 ? "+" : ""}${bp.dSys}/${bp.dDia! > 0 ? "+" : ""}${bp.dDia}` : "—"}
            caption="vs previous 4" tone={bp.dSys !== null && bp.dSys <= 0 ? "text-inrange" : "text-high"} />
        </div>
      </section>

      {/* Insulin totals */}
      <section className="animate-rise" style={{ animationDelay: "160ms" }}>
        <h2 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wider text-mute">Daily insulin · 14 days</h2>
        <Card><CardBody className="h-48">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={insulin} margin={{ top: 8, right: 8, bottom: 0, left: -22 }}>
              <CartesianGrid stroke={p.grid} vertical={false} />
              <XAxis dataKey="d" tick={{ fill: p.mute, fontSize: 11 }} tickLine={false} axisLine={false} interval={1} />
              <YAxis tick={{ fill: p.mute, fontSize: 11 }} tickLine={false} axisLine={false} />
              <Tooltip content={<ChartTooltip unit="u" />} cursor={{ fill: "transparent" }} />
              <Bar dataKey="units" name="Total" fill={p.accent} radius={[4, 4, 0, 0]} animationDuration={450} />
            </BarChart>
          </ResponsiveContainer>
        </CardBody></Card>
        <p className="mt-2 px-1 text-xs text-mute">
          These totals just describe what you logged — decisions about doses always stay with you and your care team.
        </p>
      </section>
    </div>
  );
}


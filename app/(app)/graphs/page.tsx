"use client";
import { PageHeader } from "@/components/app/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { Segmented } from "@/components/ui/segmented";
import { ChartTooltip, useChartPalette } from "@/components/charts/chart-frame";
import { classify, timeInRange, toDisplay } from "@/lib/medical";
import { readingsSince, useDB } from "@/lib/store";
import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, ReferenceArea, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis, Line, LineChart } from "recharts";

type View = "modal" | "trend" | "tir";

export default function GraphsScreen() {
  const db = useDB(); const p = useChartPalette();
  const s = db.settings;
  const [view, setView] = useState<View>("modal");
  const [days, setDays] = useState<"7" | "14" | "30">("14");
  const readings = readingsSince(db, parseInt(days));

  const modal = useMemo(() => readings.map(r => {
    const d = new Date(r.takenAt);
    return { h: d.getHours() + d.getMinutes() / 60, v: +toDisplay(r.mmol, s.unit), range: classify(r.mmol, s.targetLow, s.targetHigh) };
  }), [readings, s]);

  const trend = useMemo(() => {
    const byDay = new Map<string, number[]>();
    readings.forEach(r => {
      const k = r.takenAt.slice(0, 10);
      byDay.set(k, [...(byDay.get(k) ?? []), r.mmol]);
    });
    return [...byDay.entries()].sort().map(([k, vs]) => ({
      d: new Date(k).toLocaleDateString([], { day: "numeric", month: "short" }),
      avg: +toDisplay(vs.reduce((a, b) => a + b, 0) / vs.length, s.unit)
    }));
  }, [readings, s]);

  const tirWeeks = useMemo(() => {
    const weeks: { label: string; below: number; inRange: number; above: number }[] = [];
    for (let w = 3; w >= 0; w--) {
      const from = Date.now() - (w + 1) * 7 * 86400000, to = Date.now() - w * 7 * 86400000;
      const vs = db.readings.filter(r => { const t = new Date(r.takenAt).getTime(); return t >= from && t < to; }).map(r => r.mmol);
      weeks.push({ label: w === 0 ? "This week" : `${w}w ago`, ...timeInRange(vs, s.targetLow, s.targetHigh) });
    }
    return weeks;
  }, [db.readings, s]);

  const lo = +toDisplay(s.targetLow, s.unit), hi = +toDisplay(s.targetHigh, s.unit);
  const insight = view === "modal"
    ? "Every reading placed on a 24-hour clock. Dots that bunch together are your pattern — good material for a doctor visit."
    : view === "trend" ? "Daily averages — the shape matters more than any single day."
    : "How much of each week you spent in your zone. More teal is the win — and it usually grows slowly, which still counts.";

  return (
    <div>
      <PageHeader title="Graphs" back={false} />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Segmented aria-label="Chart type" value={view} onChange={setView}
          options={[{ value: "modal", label: "By time of day" }, { value: "trend", label: "Trend" }, { value: "tir", label: "In your zone" }]} />
        {view !== "tir" && (
          <Segmented aria-label="Date range" value={days} onChange={setDays}
            options={[{ value: "7", label: "7d" }, { value: "14", label: "14d" }, { value: "30", label: "30d" }]} />
        )}
      </div>

      <Card><CardBody className="h-72">
        <ResponsiveContainer width="100%" height="100%">
          {view === "modal" ? (
            <ScatterChart margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
              <CartesianGrid stroke={p.grid} />
              <XAxis type="number" dataKey="h" domain={[0, 24]} ticks={[0, 6, 12, 18, 24]}
                tickFormatter={h => `${h}:00`} tick={{ fill: p.mute, fontSize: 11 }} tickLine={false} axisLine={false} />
              <YAxis type="number" dataKey="v" domain={["auto", "auto"]} tick={{ fill: p.mute, fontSize: 11 }} tickLine={false} axisLine={false} />
              <ZAxis range={[70, 70]} />
              <Tooltip content={<ChartTooltip />} cursor={{ strokeDasharray: "4 4", stroke: p.mute }} />
              <ReferenceArea y1={lo} y2={hi} fill={p.accent} fillOpacity={0.07} />
              <Scatter data={modal.filter(m => m.range === "in")} fill={p.accent} isAnimationActive animationDuration={450} name="In range" />
              <Scatter data={modal.filter(m => m.range === "high")} fill={p.high} isAnimationActive animationDuration={450} name="High" shape="triangle" />
              <Scatter data={modal.filter(m => m.range === "low")} fill={p.low} isAnimationActive animationDuration={450} name="Low" shape="diamond" />
            </ScatterChart>
          ) : view === "trend" ? (
            <LineChart data={trend} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
              <CartesianGrid stroke={p.grid} vertical={false} />
              <XAxis dataKey="d" tick={{ fill: p.mute, fontSize: 11 }} tickLine={false} axisLine={false} interval="preserveStartEnd" />
              <YAxis domain={["auto", "auto"]} tick={{ fill: p.mute, fontSize: 11 }} tickLine={false} axisLine={false} />
              <Tooltip content={<ChartTooltip />} />
              <ReferenceArea y1={lo} y2={hi} fill={p.accent} fillOpacity={0.07} />
              <Line type="monotone" dataKey="avg" name="Daily average" stroke={p.accent} strokeWidth={2.5} dot={{ r: 3, fill: p.accent }} animationDuration={450} />
            </LineChart>
          ) : (
            <BarChart data={tirWeeks} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
              <CartesianGrid stroke={p.grid} vertical={false} />
              <XAxis dataKey="label" tick={{ fill: p.mute, fontSize: 11 }} tickLine={false} axisLine={false} />
              <YAxis domain={[0, 100]} tick={{ fill: p.mute, fontSize: 11 }} tickLine={false} axisLine={false} />
              <Tooltip content={<ChartTooltip unit="%" />} cursor={{ fill: "transparent" }} />
              <Bar dataKey="below" name="Low" stackId="t" fill={p.low} radius={[0, 0, 4, 4]} animationDuration={450} />
              <Bar dataKey="inRange" name="In range" stackId="t" fill={p.accent} animationDuration={450} />
              <Bar dataKey="above" name="High" stackId="t" fill={p.high} radius={[4, 4, 0, 0]} animationDuration={450} />
            </BarChart>
          )}
        </ResponsiveContainer>
      </CardBody></Card>
      <p className="mt-3 px-1 text-sm text-mute">{insight}</p>

      {/* Accessible data table */}
      <details className="mt-4 px-1">
        <summary className="cursor-pointer text-sm font-medium text-accent">View as table</summary>
        <table className="mt-2 w-full text-left text-sm">
          <thead><tr className="text-xs uppercase tracking-wider text-mute"><th className="py-1">When</th><th>Value</th><th>Status</th></tr></thead>
          <tbody>
            {readings.slice(-12).reverse().map(r => (
              <tr key={r.id} className="hairline-t">
                <td className="py-1.5">{new Date(r.takenAt).toLocaleString([], { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</td>
                <td className="tabular">{toDisplay(r.mmol, s.unit)}</td>
                <td className="capitalize">{classify(r.mmol, s.targetLow, s.targetHigh)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}

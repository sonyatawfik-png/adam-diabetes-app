"use client";
import { readingsSince, useDB } from "@/lib/store";
import { toDisplay } from "@/lib/medical";
import { Area, AreaChart, ReferenceArea, ResponsiveContainer, YAxis } from "recharts";
import { useChartPalette } from "./chart-frame";

export function TrendMini() {
  const db = useDB();
  const p = useChartPalette();
  const s = db.settings;
  const data = readingsSince(db, 14)
    .sort((a, b) => a.takenAt.localeCompare(b.takenAt))
    .map(r => ({ v: +toDisplay(r.mmol, s.unit) }));
  const lo = +toDisplay(s.targetLow, s.unit), hi = +toDisplay(s.targetHigh, s.unit);
  return (
    <div className="h-32" aria-hidden>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id="mini" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={p.accent} stopOpacity={0.35} />
              <stop offset="100%" stopColor={p.accent} stopOpacity={0} />
            </linearGradient>
          </defs>
          <YAxis hide domain={["dataMin - 1", "dataMax + 1"]} />
          <ReferenceArea y1={lo} y2={hi} fill={p.accent} fillOpacity={0.07} />
          <Area type="monotone" dataKey="v" stroke={p.accent} strokeWidth={2} fill="url(#mini)" isAnimationActive animationDuration={450} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

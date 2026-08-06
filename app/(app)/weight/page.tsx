"use client";
import { EntryStrip, StripInput } from "@/components/app/entry-strip";
import { PageHeader } from "@/components/app/page-header";
import { useToast } from "@/components/app/toaster";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { StatCard } from "@/components/app/stat-card";
import { useChartPalette, ChartTooltip } from "@/components/charts/chart-frame";
import { dayLabel } from "@/lib/format";
import { BOUNDS } from "@/lib/medical";
import { mutate, uid, useDB } from "@/lib/store";
import { queueOutbound } from "@/lib/health/engine";
import { useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export default function WeightScreen() {
  const db = useDB(); const p = useChartPalette(); const toast = useToast();
  const [val, setVal] = useState("");
  const entries = useMemo(() => [...db.weights].sort((a, b) => a.at.localeCompare(b.at)), [db.weights]);
  const latest = entries[entries.length - 1];
  const monthAgo = entries.find(e => new Date(e.at).getTime() >= Date.now() - 30 * 86400000);
  const delta = latest && monthAgo ? +(latest.kg - monthAgo.kg).toFixed(1) : null;
  const data = entries.map(e => ({ d: dayLabel(e.at), kg: e.kg }));
  const n = parseFloat(val);
  const valid = !isNaN(n) && n >= BOUNDS.weightKg.min && n <= BOUNDS.weightKg.max;

  function save() {
    if (!valid) return;
    const at = new Date().toISOString();
    mutate(d => { d.weights.push({ id: uid(), at, kg: +n.toFixed(1) }); });
    queueOutbound("weight", at, { kg: +n.toFixed(1) });   // writes across when a native bridge exists
    toast(`Weight saved — ${n.toFixed(1)} kg`); setVal("");
  }

  return (
    <div className="pb-24">
      <PageHeader title="Weight" sub={latest ? `Target ${db.settings.weightTargetKg} kg` : undefined} />
      <div className="mb-4 grid grid-cols-3 gap-3">
        <StatCard size="sm" label="Current" value={latest ? `${latest.kg}` : "—"} unit="kg" />
        <StatCard size="sm" label="30-day" value={delta !== null ? `${delta > 0 ? "+" : ""}${delta}` : "—"} unit="kg"
          tone={delta !== null && delta < 0 ? "text-inrange" : undefined} />
        <StatCard size="sm" label="To target" value={latest ? `${(latest.kg - db.settings.weightTargetKg).toFixed(1)}` : "—"} unit="kg" />
      </div>
      <Card>
        <CardHeader>Trend</CardHeader>
        <CardBody className="h-56 pt-0">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
              <CartesianGrid stroke={p.grid} vertical={false} />
              <XAxis dataKey="d" tick={{ fill: p.mute, fontSize: 11 }} tickLine={false} axisLine={false} interval="preserveStartEnd" />
              <YAxis domain={["dataMin - 1", "dataMax + 1"]} tick={{ fill: p.mute, fontSize: 11 }} tickLine={false} axisLine={false} />
              <Tooltip content={<ChartTooltip unit="kg" />} />
              <ReferenceLine y={db.settings.weightTargetKg} stroke={p.mute} strokeDasharray="5 4" />
              <Line type="monotone" dataKey="kg" name="Weight" stroke={p.data} strokeWidth={2.5} dot={{ r: 3, fill: p.data }} animationDuration={450} />
            </LineChart>
          </ResponsiveContainer>
        </CardBody>
      </Card>
      <EntryStrip onSave={save} disabled={!valid}>
        <StripInput inputMode="decimal" placeholder="84.6" value={val} aria-label="Weight in kilograms"
          onChange={e => setVal(e.target.value.replace(/[^0-9.]/g, ""))} className="tabular" />
        <span className="text-sm text-mute">kg</span>
      </EntryStrip>
    </div>
  );
}

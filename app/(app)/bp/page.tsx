"use client";
import { EntryStrip, StripInput } from "@/components/app/entry-strip";
import { PageHeader } from "@/components/app/page-header";
import { useToast } from "@/components/app/toaster";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { ChartTooltip, useChartPalette } from "@/components/charts/chart-frame";
import { cn } from "@/lib/cn";
import { dayLabel, relTime } from "@/lib/format";
import { BOUNDS } from "@/lib/medical";
import { mutate, uid, useDB } from "@/lib/store";
import { queueOutbound } from "@/lib/health/engine";
import { useMemo, useRef, useState } from "react";
import { CartesianGrid, Line, LineChart, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

function classifyBp(sys: number, dia: number) {
  if (sys >= 140 || dia >= 90) return { label: "High", cls: "bg-low/15 text-low ring-low/30" };
  if (sys >= 130 || dia >= 85) return { label: "Elevated", cls: "bg-high/15 text-high ring-high/30" };
  return { label: "Normal", cls: "bg-inrange/15 text-inrange ring-inrange/30" };
}

export default function BpScreen() {
  const db = useDB(); const p = useChartPalette(); const toast = useToast();
  const [sys, setSys] = useState(""); const [dia, setDia] = useState(""); const [pulse, setPulse] = useState("");
  const diaRef = useRef<HTMLInputElement>(null); const pulseRef = useRef<HTMLInputElement>(null);

  const entries = useMemo(() => [...db.bps].sort((a, b) => a.at.localeCompare(b.at)), [db.bps]);
  const latest = entries[entries.length - 1];
  const data = entries.map(e => ({ d: dayLabel(e.at), sys: e.sys, dia: e.dia }));
  const nSys = parseInt(sys), nDia = parseInt(dia);
  const swapped = !isNaN(nSys) && !isNaN(nDia) && nDia > nSys;
  const valid = !isNaN(nSys) && !isNaN(nDia) && !swapped &&
    nSys >= BOUNDS.systolic.min && nSys <= BOUNDS.systolic.max &&
    nDia >= BOUNDS.diastolic.min && nDia <= BOUNDS.diastolic.max;

  function save() {
    if (!valid) return;
    const at = new Date().toISOString();
    mutate(d => { d.bps.push({ id: uid(), at, sys: nSys, dia: nDia, pulse: parseInt(pulse) || undefined }); });
    queueOutbound("blood_pressure", at, { sys: nSys, dia: nDia });
    toast(`Blood pressure saved — ${nSys}/${nDia}`);
    setSys(""); setDia(""); setPulse("");
  }

  return (
    <div className="pb-24">
      <PageHeader title="Blood Pressure" sub="Top number first, then the bottom one — same as your monitor shows" />
      {latest && (
        <Card className="mb-4">
          <CardBody className="flex items-center gap-4">
            <div>
              <div className="tabular text-display leading-none">{latest.sys}<span className="text-mute">/</span>{latest.dia}</div>
              <div className="mt-1 text-xs text-mute">{latest.pulse ? `${latest.pulse} bpm · ` : ""}{relTime(latest.at)}</div>
            </div>
            <span className={cn("ml-auto rounded-full px-3 py-1 text-xs font-bold ring-1", classifyBp(latest.sys, latest.dia).cls)}>
              {classifyBp(latest.sys, latest.dia).label}
            </span>
          </CardBody>
        </Card>
      )}
      <Card>
        <CardHeader>Systolic / Diastolic</CardHeader>
        <CardBody className="h-56 pt-0">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
              <CartesianGrid stroke={p.grid} vertical={false} />
              <XAxis dataKey="d" tick={{ fill: p.mute, fontSize: 11 }} tickLine={false} axisLine={false} interval="preserveStartEnd" />
              <YAxis domain={[50, 160]} tick={{ fill: p.mute, fontSize: 11 }} tickLine={false} axisLine={false} />
              <Tooltip content={<ChartTooltip />} />
              <ReferenceArea y1={90} y2={130} fill={p.accent} fillOpacity={0.06} />
              <Line type="monotone" dataKey="sys" name="Systolic" stroke={p.data} strokeWidth={2.5} dot={{ r: 3, fill: p.data }} animationDuration={450} />
              <Line type="monotone" dataKey="dia" name="Diastolic" stroke={p.data} strokeOpacity={0.5} strokeWidth={2} dot={{ r: 2.5, fill: p.data, fillOpacity: 0.5 }} animationDuration={450} />
            </LineChart>
          </ResponsiveContainer>
        </CardBody>
      </Card>
      {swapped && (
        <p className="mt-3 text-sm text-high">
          These look swapped — <button className="font-semibold underline" onClick={() => { setSys(dia); setDia(sys); }}>flip them?</button>
        </p>
      )}
      <EntryStrip onSave={save} disabled={!valid}>
        <StripInput inputMode="numeric" placeholder="SYS" aria-label="Systolic" value={sys} className="tabular w-20"
          onChange={e => { const v = e.target.value.replace(/\D/g, ""); setSys(v); if (v.length === 3) diaRef.current?.focus(); }} />
        <StripInput ref={diaRef} inputMode="numeric" placeholder="DIA" aria-label="Diastolic" value={dia} className="tabular w-20"
          onChange={e => { const v = e.target.value.replace(/\D/g, ""); setDia(v); if (v.length >= 2 && parseInt(v) > 40) pulseRef.current?.focus(); }} />
        <StripInput ref={pulseRef} inputMode="numeric" placeholder="Pulse" aria-label="Pulse" value={pulse} className="tabular w-20"
          onChange={e => setPulse(e.target.value.replace(/\D/g, ""))} />
      </EntryStrip>
    </div>
  );
}

"use client";
import { PageHeader } from "@/components/app/page-header";
import { useToast } from "@/components/app/toaster";
import { Card, CardBody } from "@/components/ui/card";
import { cn } from "@/lib/cn";
import { relTime } from "@/lib/format";
import { mutate, uid, useDB } from "@/lib/store";
import { Button } from "@/components/ui/button";
import { Syringe } from "lucide-react";
import { useState } from "react";

const zones: { id: string; label: string; x: number; y: number }[] = [
  { id: "arm_l", label: "Left arm", x: 22, y: 30 }, { id: "arm_r", label: "Right arm", x: 78, y: 30 },
  { id: "abdomen_ul", label: "Upper-left abdomen", x: 41, y: 42 }, { id: "abdomen_ur", label: "Upper-right abdomen", x: 59, y: 42 },
  { id: "abdomen_ll", label: "Lower-left abdomen", x: 41, y: 52 }, { id: "abdomen_lr", label: "Lower-right abdomen", x: 59, y: 52 },
  { id: "thigh_l", label: "Left thigh", x: 41, y: 72 }, { id: "thigh_r", label: "Right thigh", x: 59, y: 72 }
];

export default function InjectionScreen() {
  const db = useDB(); const toast = useToast();
  /** Zone awaiting confirmation — tap selects, then units are confirmed. */
  const [pending, setPending] = useState<{ id: string; label: string } | null>(null);
  const lastBolus = [...db.doses].filter(d => d.kind === "bolus").sort((a, b) => b.takenAt.localeCompare(a.takenAt))[0];
  const [units, setUnits] = useState<number>(lastBolus?.units ?? 6);
  const lastBySite = new Map<string, string>();
  [...db.doses].sort((a, b) => a.takenAt.localeCompare(b.takenAt)).forEach(d => { if (d.site) lastBySite.set(d.site, d.takenAt); });

  function daysSince(site: string) {
    const t = lastBySite.get(site);
    return t ? Math.floor((Date.now() - new Date(t).getTime()) / 86400000) : 99;
  }
  function tone(d: number) { return d >= 7 ? "fill-inrange/70" : d >= 3 ? "fill-high/70" : "fill-low/70"; }
  const recommended = zones.reduce((a, b) => (daysSince(b.id) > daysSince(a.id) ? b : a));

  /** Step 1: tapping a zone only selects it — dosing data is never assumed. */
  function pick(zone: string, label: string) { setPending({ id: zone, label }); }

  /** Step 2: confirm with the real units (validated against clinical bounds). */
  function confirm() {
    if (!pending || units < 0.5 || units > 100) return;
    mutate(d => { d.doses.push({ id: uid(), takenAt: new Date().toISOString(), kind: "bolus", brand: "NovoRapid", units, site: pending.id }); });
    toast(`Logged — ${units}u, ${pending.label.toLowerCase()}`);
    setPending(null);
  }

  return (
    <div>
      <PageHeader title="Injection Tracker" sub={`Recommended next: ${recommended.label}`} />
      <Card className="mb-4"><CardBody className="flex justify-center py-4">
        <svg viewBox="0 0 100 100" className="h-80 w-auto" role="group" aria-label="Injection site map">
          {/* figure */}
          <circle cx="50" cy="12" r="7" className="fill-none stroke-mute/40" strokeWidth="1.5" />
          <path d="M50 19 v30 M35 26 h30 M35 26 l-8 16 M65 26 l8 16 M50 49 l-9 34 M50 49 l9 34"
            className="fill-none stroke-mute/40" strokeWidth="1.5" strokeLinecap="round" />
          {/* zones */}
          {zones.map(z => {
            const d = daysSince(z.id);
            const rec = z.id === recommended.id;
            return (
              <g key={z.id}>
                {rec && <circle cx={z.x} cy={z.y} r="7.5" className="fill-none stroke-accent animate-pulse" strokeWidth="1" />}
                <circle cx={z.x} cy={z.y} r="5" tabIndex={0} role="button"
                  aria-label={`${z.label}, last used ${d >= 99 ? "never" : `${d} days ago`}${rec ? ", recommended" : ""}. Press to select for logging.`}
                  onClick={() => pick(z.id, z.label)}
                  onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(z.id, z.label); } }}
                  className={cn("cursor-pointer stroke-base transition-all hover:opacity-80 focus:outline-none", tone(d))} strokeWidth="1" />
              </g>
            );
          })}
        </svg>
      </CardBody></Card>

      {pending && (
        <Card className="mb-4 ring-1 ring-accent/30 animate-pop">
          <CardBody className="flex items-center gap-3">
            <div className="flex-1">
              <div className="text-sm font-semibold">{pending.label}</div>
              <div className="text-xs text-mute">Confirm the units before it enters the record.</div>
            </div>
            <Button size="icon" aria-label="Decrease units" onClick={() => setUnits(u => Math.max(0.5, u - 1))}>−</Button>
            <span className="tabular w-12 text-center text-xl font-semibold">{units}<span className="ml-0.5 text-xs text-mute">u</span></span>
            <Button size="icon" aria-label="Increase units" onClick={() => setUnits(u => Math.min(100, u + 1))}>+</Button>
            <Button variant="primary" onClick={confirm}>Log</Button>
          </CardBody>
        </Card>
      )}
      <div className="mb-4 flex justify-center gap-4 text-[11px] text-mute">
        <Legend cls="bg-inrange/70" label="Rested" /><Legend cls="bg-high/70" label="Recent" /><Legend cls="bg-low/70" label="Too soon" />
      </div>

      <h2 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wider text-mute">Recent injections</h2>
      <Card>
        <ul>
          {[...db.doses].filter(d => d.site).sort((a, b) => b.takenAt.localeCompare(a.takenAt)).slice(0, 6).map((d, i) => (
            <li key={d.id} className={cn("flex items-center gap-3 px-5 py-3", i > 0 && "hairline-t")}>
              <Syringe className="h-4 w-4 text-accent" aria-hidden />
              <span className="flex-1 text-sm"><span className="tabular font-semibold">{d.units}u</span> {d.brand} · {zones.find(z => z.id === d.site)?.label ?? d.site}</span>
              <span className="text-xs text-mute">{relTime(d.takenAt)}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
function Legend({ cls, label }: { cls: string; label: string }) {
  return <span className="flex items-center gap-1.5"><span className={cn("h-2.5 w-2.5 rounded-full", cls)} />{label}</span>;
}

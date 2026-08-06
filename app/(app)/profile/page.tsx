"use client";
import { PageHeader } from "@/components/app/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { StatCard } from "@/components/app/stat-card";
import { toDisplay, unitLabel, mean } from "@/lib/medical";
import { readingsSince, useDB } from "@/lib/store";
import { Phone, ShieldAlert } from "lucide-react";

export default function ProfileScreen() {
  const db = useDB();
  const s = db.settings;
  const lastW = [...db.weights].sort((a, b) => b.at.localeCompare(a.at))[0];
  const lastBp = [...db.bps].sort((a, b) => b.at.localeCompare(a.at))[0];
  const avg = mean(readingsSince(db, 30).map(r => r.mmol));

  return (
    <div className="space-y-5">
      <PageHeader title="Profile" back={false} />

      <Card><CardBody className="flex items-center gap-4">
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-accent/15 text-2xl font-bold text-accent">A</span>
        <div>
          <div className="text-headline">{s.name}</div>
          <div className="text-sm text-mute">Type 2 · diagnosed 2019</div>
          <div className="text-xs text-mute">Targets {toDisplay(s.targetLow, s.unit)}–{toDisplay(s.targetHigh, s.unit)} {unitLabel(s.unit)}</div>
        </div>
      </CardBody></Card>

      <section>
        <h2 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wider text-mute">Latest results</h2>
        <div className="grid grid-cols-3 gap-3">
          <StatCard size="sm" label="30-day avg" value={toDisplay(avg, s.unit)} />
          <StatCard size="sm" label="Weight" value={lastW ? `${lastW.kg} kg` : "—"} />
          <StatCard size="sm" label="BP" value={lastBp ? `${lastBp.sys}/${lastBp.dia}` : "—"} />
        </div>
      </section>

      <section>
        <h2 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wider text-mute">Care team</h2>
        <Card>
          {[
            { name: "Dr Chen", role: "Endocrinologist", phone: "0400 000 001" },
            { name: "Dr Patel", role: "GP", phone: "0400 000 002" }
          ].map((d, i) => (
            <div key={d.name} className={`flex items-center gap-3 px-5 py-3.5 ${i > 0 ? "hairline-t" : ""}`}>
              <div className="flex-1">
                <div className="text-sm font-medium">{d.name}</div>
                <div className="text-xs text-mute">{d.role}</div>
              </div>
              <a href={`tel:${d.phone.replace(/\s/g, "")}`} aria-label={`Call ${d.name}`}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-accent/12 text-accent">
                <Phone className="h-4 w-4" />
              </a>
            </div>
          ))}
        </Card>
      </section>

      {/* Emergency card — always light, designed for a stranger under stress */}
      <section aria-label="Emergency card">
        <h2 className="mb-2 flex items-center gap-1.5 px-1 text-xs font-semibold uppercase tracking-wider text-low">
          <ShieldAlert className="h-3.5 w-3.5" /> Emergency card
        </h2>
        <div className="rounded-card bg-white p-5 text-[#111418] shadow-softlg ring-2 ring-low/50">
          <p className="text-lg font-extrabold tracking-tight">ADAM HAS TYPE 2 DIABETES</p>
          <p className="mt-2 text-[15px] leading-snug">
            If confused or unconscious: <strong>do not give insulin.</strong> If awake and able to swallow,
            give fast-acting sugar (juice, glucose tablets). If unconscious, call emergency services.
            <a href="/safety/emergency" className="mt-2 block font-bold text-[#0FA396]">Full emergency screen (for helpers) →</a>
          </p>
          <div className="mt-4 space-y-1.5">
            {[...s.emergencyContacts.map(c => ({ label: `${c.name} (${c.relation})`, phone: c.phone })),
               ...s.careTeam.slice(0, 1).map(d => ({ label: `${d.name} (${d.role.toLowerCase()})`, phone: d.phone }))].map(c => (
              <a key={c.phone} href={`tel:${c.phone.replace(/\s/g, "")}`} className="block text-xl font-bold text-[#0FA396]">
                {c.label} — {c.phone}
              </a>
            ))}
          </div>
          <p className="mt-4 text-xs text-black/50">Takes: NovoRapid, Lantus, Ozempic, Metformin.</p>
        </div>
      </section>
    </div>
  );
}

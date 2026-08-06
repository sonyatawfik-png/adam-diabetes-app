"use client";
/**
 * My Safety Plan — everything editable, saved as you type (debounced),
 * mirrored to the server (best effort) so emergency-trusted family can see
 * it. Adam's own instructions get the most room: the plan's voice is his.
 */
import { PageHeader } from "@/components/app/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase/client";
import { mutate, useDB } from "@/lib/store";
import { useEffect, useRef } from "react";

/** Debounced server mirror — the plan is useful to family only if it travels. */
function useMirror(plan: unknown) {
  const t = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    clearTimeout(t.current);
    t.current = setTimeout(async () => {
      const sb = getSupabase(); if (!sb) return;
      const { data } = await sb.auth.getUser();
      if (data.user) void sb.from("safety_plans").upsert({ user_id: data.user.id, plan, updated_at: new Date().toISOString() });
    }, 2500);
    return () => clearTimeout(t.current);
  }, [plan]);
}

export default function SafetyPlanScreen() {
  const db = useDB();
  const p = db.safetyPlan;
  const s = db.settings;
  useMirror(p);

  const set = (fn: (sp: typeof p) => void) => mutate(d => fn(d.safetyPlan));

  return (
    <div className="space-y-5">
      <PageHeader title="My Safety Plan" sub="Saved as you type · shared only with family you've trusted with emergencies" />

      <Section title="People to call">
        <Card><CardBody className="space-y-3">
          {s.emergencyContacts.map((c, i) => (
            <PlanRow key={`ec${i}`} label={`${c.relation} — emergency contact`}
              a={c.name} onA={v => mutate(d => { d.settings.emergencyContacts[i].name = v; })}
              b={c.phone} onB={v => mutate(d => { d.settings.emergencyContacts[i].phone = v; })} />
          ))}
          {s.careTeam.map((c, i) => (
            <PlanRow key={`ct${i}`} label={c.role}
              a={c.name} onA={v => mutate(d => { d.settings.careTeam[i].name = v; })}
              b={c.phone} onB={v => mutate(d => { d.settings.careTeam[i].phone = v; })} />
          ))}
          <PlanRow label="Preferred hospital" a={p.hospital.name} onA={v => set(x => { x.hospital.name = v; })}
            b={p.hospital.phone} onB={v => set(x => { x.hospital.phone = v; })} />
          <PlanRow label="Pharmacy" a={p.pharmacy.name} onA={v => set(x => { x.pharmacy.name = v; })}
            b={p.pharmacy.phone} onB={v => set(x => { x.pharmacy.phone = v; })} />
          <Field label="Preferred support person" hint="Who you'd want beside you"
            value={p.supportPerson} onChange={v => set(x => { x.supportPerson = v; })} />
        </CardBody></Card>
      </Section>

      <Section title="Medical information">
        <Card><CardBody className="space-y-3">
          <Field label="Known allergies" value={p.allergies} onChange={v => set(x => { x.allergies = v; })} />
          <Field label="Medical conditions" value={p.conditions} onChange={v => set(x => { x.conditions = v; })} />
          <Field label="Blood type (optional)" value={p.bloodType} onChange={v => set(x => { x.bloodType = v; })} placeholder="Leave blank if unsure — that's fine" />
          <Field label="Vaccinations" value={p.vaccinations} onChange={v => set(x => { x.vaccinations = v; })} placeholder="e.g. Flu — April 2026" />
          <p className="text-xs text-mute">Current medications appear automatically from your medication list — nothing to retype.</p>
        </CardBody></Card>
      </Section>

      <Section title="In your own words">
        <Card><CardBody>
          <label htmlFor="instr" className="mb-1 block text-xs font-semibold text-mute">
            Emergency instructions — what should someone helping you know or do?
          </label>
          <textarea id="instr" value={p.instructions} onChange={e => set(x => { x.instructions = e.target.value; })}
            rows={5} className="w-full resize-none rounded-xl bg-overlay p-3 text-sm leading-relaxed outline-none ring-accent/50 focus:ring-2" />
          <p className="mt-1.5 text-xs text-mute">These words appear, exactly as written, on the emergency screen.</p>
        </CardBody></Card>
      </Section>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <section><h2 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wider text-mute">{title}</h2>{children}</section>;
}
function Field({ label, value, onChange, hint, placeholder }: { label: string; value: string; onChange: (v: string) => void; hint?: string; placeholder?: string }) {
  return (
    <div>
      <label className="mb-1 block text-xs font-semibold text-mute">{label}{hint && <span className="font-normal"> · {hint}</span>}</label>
      <Input value={value} placeholder={placeholder} onChange={e => onChange(e.target.value)} aria-label={label} />
    </div>
  );
}
function PlanRow({ label, a, b, onA, onB }: { label: string; a: string; b: string; onA: (v: string) => void; onB: (v: string) => void }) {
  return (
    <div>
      <div className="mb-1 text-xs font-semibold text-mute">{label}</div>
      <div className="flex gap-2">
        <Input value={a} onChange={e => onA(e.target.value)} aria-label={`${label} name`} className="flex-1" />
        <Input value={b} onChange={e => onB(e.target.value)} aria-label={`${label} phone`} inputMode="tel" className="w-40" />
      </div>
    </div>
  );
}

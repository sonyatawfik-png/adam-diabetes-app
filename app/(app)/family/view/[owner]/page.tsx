"use client";
/**
 * The family member's window — read-only, exactly what was granted.
 * Each section loads independently: a missing permission shows a quiet
 * "not shared" line, never an error, because absence of trust granted is
 * a normal state, not a failure.
 */
import { PageHeader } from "@/components/app/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { familyFetch } from "@/lib/family/api";
import { cn } from "@/lib/cn";
import { CalendarClock, Droplet, LifeBuoy, Pill } from "lucide-react";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";

/** Per-section fetch state: loading → data | "not-shared". */
function useScope<T>(owner: string, scope: string) {
  const [state, setState] = useState<T | "not-shared" | null>(null);
  useEffect(() => {
    familyFetch<T>(`/api/family/data?owner=${owner}&scope=${scope}`)
      .then(setState)
      .catch(e => setState((e as Error).message.includes("hasn't shared") ? "not-shared" : "not-shared"));
  }, [owner, scope]);
  return state;
}

export default function FamilyView() {
  const { owner } = useParams<{ owner: string }>();
  const summary = useScope<{ name: string; mean_mmol: number; readings_count: number; tir: { below: number; in: number; above: number } | null }>(owner, "summary");
  const glucose = useScope<{ readings: { taken_at: string; value_mmol: number; context: string }[] }>(owner, "glucose");
  const meds = useScope<{ medications: { name: string; strength: string; note: string | null }[] }>(owner, "medications");
  const appts = useScope<{ appointments: { scheduled_at: string; purpose: string | null }[] }>(owner, "appointments");

  return (
    <div className="space-y-5">
      <PageHeader title={summary && summary !== "not-shared" ? `${summary.name}'s log` : "Their log"}
        sub="You see exactly what they've chosen to share — nothing more" />

      {/* Reports summary */}
      {summary === null ? <Skeleton className="h-24 rounded-card" /> : summary !== "not-shared" && summary.tir && (
        <Card><CardBody>
          <div className="text-xs font-semibold uppercase tracking-wider text-mute">Last 14 days</div>
          <div className="mt-1 text-sm">
            Typical reading <span className="tabular font-semibold">{summary.mean_mmol} mmol/L</span> ·{" "}
            in their zone <span className="tabular font-semibold text-inrange">{summary.tir.in}%</span> of the time ·{" "}
            {summary.readings_count} readings
          </div>
        </CardBody></Card>
      )}

      <ScopeSection title="Recent glucose" icon={Droplet} state={glucose}
        render={(d: any) => d.readings.length === 0 ? <Empty /> : (
          <Card>{d.readings.slice(0, 8).map((r: any, i: number) => (
            <div key={i} className={cn("flex items-center gap-3 px-5 py-2.5 text-sm", i > 0 && "hairline-t")}>
              <span className="tabular font-semibold">{Number(r.value_mmol).toFixed(1)}</span>
              <span className="text-xs text-mute">mmol/L</span>
              <time className="ml-auto text-xs text-mute">
                {new Date(r.taken_at).toLocaleString([], { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
              </time>
            </div>))}
          </Card>)} />

      <ScopeSection title="Medications" icon={Pill} state={meds}
        render={(d: any) => d.medications.length === 0 ? <Empty /> : (
          <Card>{d.medications.map((m: any, i: number) => (
            <div key={i} className={cn("px-5 py-3", i > 0 && "hairline-t")}>
              <div className="text-sm font-medium">{m.name} <span className="font-normal text-mute">{m.strength}</span></div>
              {m.note && <div className="text-xs text-mute">{m.note}</div>}
            </div>))}
          </Card>)} />

      <ScopeSection title="Upcoming appointments" icon={CalendarClock} state={appts}
        render={(d: any) => d.appointments.length === 0 ? <Empty /> : (
          <Card>{d.appointments.map((a: any, i: number) => (
            <div key={i} className={cn("flex items-center gap-3 px-5 py-3 text-sm", i > 0 && "hairline-t")}>
              <span className="flex-1">{a.purpose ?? "Appointment"}</span>
              <time className="text-xs text-mute">{new Date(a.scheduled_at).toLocaleDateString([], { day: "numeric", month: "short" })}</time>
            </div>))}
          </Card>)} />

      <SafetySection owner={owner} />

      <p className="px-1 text-xs text-mute">
        This view is read-only. Being here for them is the job — the numbers are just the window.
      </p>
    </div>
  );
}

function ScopeSection({ title, icon: Icon, state, render }:
  { title: string; icon: any; state: unknown; render: (d: any) => React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 flex items-center gap-1.5 px-1 text-xs font-semibold uppercase tracking-wider text-mute">
        <Icon className="h-3.5 w-3.5" aria-hidden /> {title}
      </h2>
      {state === null ? <Skeleton className="h-20 rounded-card" />
        : state === "not-shared" ? <p className="px-1 text-sm text-mute">Not shared with you.</p>
        : render(state)}
    </section>
  );
}
function Empty() { return <p className="px-1 text-sm text-mute">Nothing here yet.</p>; }

/** Their safety plan — visible only with emergency-alert trust. */
function SafetySection({ owner }: { owner: string }) {
  const state = useScope<{ plan: any; medications: { name: string; strength: string; is_insulin: boolean }[] }>(owner, "safety");
  if (state === null || state === "not-shared" || !state.plan) return null;
  const p = state.plan;
  return (
    <section>
      <h2 className="mb-2 flex items-center gap-1.5 px-1 text-xs font-semibold uppercase tracking-wider text-mute">
        <LifeBuoy className="h-3.5 w-3.5" aria-hidden /> Their safety plan
      </h2>
      <Card><CardBody className="space-y-2 text-sm leading-relaxed">
        {p.instructions && <p className="rounded-xl bg-overlay p-3 font-medium">{p.instructions}</p>}
        <p><span className="text-mute">Hospital:</span> {p.hospital?.name} · {p.hospital?.phone}</p>
        <p><span className="text-mute">Allergies:</span> {p.allergies || "None known"}</p>
        {state.medications.length > 0 && (
          <p><span className="text-mute">Medications:</span> {state.medications.map(m => `${m.name}${m.is_insulin ? " (insulin)" : ""}`).join(", ")}</p>
        )}
      </CardBody></Card>
    </section>
  );
}

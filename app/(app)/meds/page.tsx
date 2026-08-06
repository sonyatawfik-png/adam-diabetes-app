"use client";
import { PageHeader } from "@/components/app/page-header";
import { useToast } from "@/components/app/toaster";
import { Card, CardBody } from "@/components/ui/card";
import { cn } from "@/lib/cn";
import { mutate, useDB } from "@/lib/store";
import { plainMedPurpose } from "@/lib/plain";
import { daysOfSupply, stockOf } from "@/lib/inventory";
import Link from "next/link";
import { PackageOpen, ChevronRight } from "lucide-react";
import { Moon, Pill, Sun, Sunset, Syringe, CloudSun } from "lucide-react";

const slotIcons = { morning: Sun, lunch: CloudSun, dinner: Sunset, bedtime: Moon } as const;

export default function MedsScreen() {
  const db = useDB();
  const toast = useToast();

  /** Weekly meds: logging a dose resets the 7-day due clock (and the alert). */
  function logWeekly(id: string, name: string) {
    mutate(d => { const m = d.meds.find(x => x.id === id); if (m) m.lastTakenAt = new Date().toISOString(); });
    toast(`${name} logged — next due in 7 days`);
  }
  const insulins = db.meds.filter(m => m.isInsulin);
  const others = db.meds.filter(m => !m.isInsulin);
  return (
    <div>
      <PageHeader title="Medications" sub={`${db.meds.length} active`} />
      <Link href="/meds/inventory" className="mb-4 block">
        <Card className="transition-transform active:scale-[0.99]">
          <CardBody className="flex items-center gap-3">
            <PackageOpen className="h-5 w-5 text-accent" aria-hidden />
            <span className="flex-1 text-sm font-medium">Medication supply — stock, refills and expiry</span>
            <ChevronRight className="h-4 w-4 text-mute" aria-hidden />
          </CardBody>
        </Card>
      </Link>
      <Section title="Insulin & injectables" meds={insulins} accent onLogWeekly={logWeekly} db={db} />
      <Section title="Other medications" meds={others} onLogWeekly={logWeekly} db={db} />
      <p className="mt-4 px-1 text-xs text-mute">
        This list is your record. Questions about any of them belong to your care team — and no question is too small.
      </p>
    </div>
  );
}
function Section({ title, meds, accent, onLogWeekly, db }: { title: string; meds: any[]; accent?: boolean; onLogWeekly: (id: string, name: string) => void; db: any }) {
  if (!meds.length) return null;
  return (
    <section className="mb-5">
      <h2 className={cn("mb-2 px-1 text-xs font-semibold uppercase tracking-wider", accent ? "text-accent" : "text-mute")}>{title}</h2>
      <div className="space-y-3">
        {meds.map(m => (
          <Card key={m.id} className={cn(accent && "ring-1 ring-accent/20")}>
            <CardBody className="flex items-center gap-4">
              <span className={cn("flex h-11 w-11 items-center justify-center rounded-xl", m.isInsulin ? "bg-accent/15 text-accent" : "bg-data/15 text-data")}>
                {m.isInsulin ? <Syringe className="h-5 w-5" /> : <Pill className="h-5 w-5" />}
              </span>
              <div className="flex-1">
                <div className="text-headline">{m.name}</div>
                <div className="text-xs text-mute">{m.strength}</div>
                {plainMedPurpose[m.name] && (
                  <div className="mt-1 text-xs leading-snug text-mute">{plainMedPurpose[m.name]}</div>
                )}
                <div className="mt-1.5 flex items-center gap-1.5">
                  {m.schedule === "weekly" ? (
                    <span className="rounded-full bg-overlay px-2 py-0.5 text-[10px] font-bold text-mute ring-1 ring-hairline/10">WEEKLY</span>
                  ) : (
                    (Object.keys(slotIcons) as (keyof typeof slotIcons)[]).map(s => {
                      const I = slotIcons[s];
                      const on = (m.schedule as string[]).includes(s);
                      return <I key={s} className={cn("h-3.5 w-3.5", on ? "text-accent" : "text-mute/25")} aria-label={on ? s : undefined} aria-hidden={!on} />;
                    })
                  )}
                </div>
              </div>
              <div className="flex flex-col items-end gap-1.5">
                {(() => {
                  // Computed days of supply (falls back to the legacy field).
                  const days = daysOfSupply(m, db);
                  const expired = stockOf(m, db)?.status === "expired";
                  return (
                    <div className="text-right">
                      <div className={cn("tabular text-sm font-semibold",
                        expired || days <= 3 ? "text-low" : days <= 7 ? "text-high" : "text-mute")}>
                        {expired ? "exp." : `${days}d`}
                      </div>
                      <div className="text-[10px] text-mute">{expired ? "expired" : "supply"}</div>
                    </div>
                  );
                })()}
                {m.schedule === "weekly" && (
                  <button onClick={() => onLogWeekly(m.id, m.name)}
                    className="rounded-full bg-accent/12 px-3 py-1 text-xs font-semibold text-accent">
                    Log dose
                  </button>
                )}
              </div>
            </CardBody>
          </Card>
        ))}
      </div>
    </section>
  );
}

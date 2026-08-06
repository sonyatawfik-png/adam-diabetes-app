"use client";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/cn";
import { timeOf } from "@/lib/format";
import { classify, timeInRange, toDisplay } from "@/lib/medical";
import { useDB } from "@/lib/store";
import { plainInsulinKind } from "@/lib/plain";
import { TirBar } from "@/components/app/tir-bar";
import { Activity, ChevronLeft, ChevronRight, Droplet, NotebookPen, Syringe, UtensilsCrossed } from "lucide-react";
import { useCallback, useMemo, useState } from "react";

type Ev = { at: string; icon: any; tone: string; title: string; sub?: string };

export default function DayTimeline() {
  const db = useDB();
  const s = db.settings;
  const [offset, setOffset] = useState(0);
  const day = useMemo(() => { const d = new Date(); d.setDate(d.getDate() - offset); return d; }, [offset]);
  const key = day.toISOString().slice(0, 10);
  // Stable per-day predicate: memoised on `key` so the events memo below can
  // list it as a dependency without re-running every render (audit fix).
  const inDay = useCallback((iso: string) => iso.slice(0, 10) === key, [key]);

  const events: Ev[] = useMemo(() => {
    const evs: Ev[] = [];
    db.readings.filter(r => inDay(r.takenAt)).forEach(r => {
      const c = classify(r.mmol, s.targetLow, s.targetHigh);
      evs.push({ at: r.takenAt, icon: Droplet, tone: c === "low" ? "text-low" : c === "high" ? "text-high" : "text-inrange",
        title: `${toDisplay(r.mmol, s.unit)} ${s.unit === "mmol" ? "mmol/L" : "mg/dL"}`, sub: (r.sourceLabel ? `from ${r.sourceLabel}` : r.context === "fasting" ? "before breakfast" : r.context === "pre_meal" ? "before eating" : r.context === "post_meal" ? "after eating" : r.context) });
    });
    db.doses.filter(d => inDay(d.takenAt)).forEach(d =>
      evs.push({ at: d.takenAt, icon: Syringe, tone: "text-accent", title: `${d.units}u ${d.brand}`, sub: plainInsulinKind[d.kind] ?? d.kind }));
    db.meals.filter(m => inDay(m.eatenAt)).forEach(m =>
      evs.push({ at: m.eatenAt, icon: UtensilsCrossed, tone: "text-mute", title: `${m.carbsG}g carbs`, sub: m.description }));
    db.exercise.filter(e => inDay(e.at)).forEach(e =>
      evs.push({ at: e.at, icon: Activity, tone: "text-data", title: `${e.type} · ${e.minutes} min`, sub: e.intensity }));
    return evs.sort((a, b) => a.at.localeCompare(b.at));
  }, [db, inDay, s]);

  const dayReadings = db.readings.filter(r => inDay(r.takenAt)).map(r => r.mmol);
  const tir = timeInRange(dayReadings, s.targetLow, s.targetHigh);

  return (
    <div>
      <PageHeader title="Today's Timeline" back={false}
        sub={day.toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" })}
        action={
          <div className="flex gap-1">
            <button aria-label="Previous day" onClick={() => setOffset(o => o + 1)} className="rounded-full p-2 text-mute hover:bg-raised"><ChevronLeft className="h-5 w-5" /></button>
            <button aria-label="Next day" disabled={offset === 0} onClick={() => setOffset(o => Math.max(0, o - 1))} className="rounded-full p-2 text-mute hover:bg-raised disabled:opacity-30"><ChevronRight className="h-5 w-5" /></button>
          </div>
        } />

      {dayReadings.length > 0 && <TirBar {...tir} className="mb-6" />}

      {events.length === 0 ? (
        <EmptyState text="Nothing logged this day. The + button is how a day starts." />
      ) : (
        <ol className="relative ml-3 space-y-3 border-l border-hairline/10 pl-6">
          {events.map((e, i) => (
            <li key={i} className="relative animate-rise" style={{ animationDelay: `${Math.min(i * 30, 300)}ms` }}>
              <span className={cn("absolute -left-[31px] top-4 h-2.5 w-2.5 rounded-full ring-4 ring-base", e.tone.replace("text-", "bg-"))} />
              <Card className="flex items-center gap-3 px-4 py-3">
                <e.icon className={cn("h-5 w-5 shrink-0", e.tone)} aria-hidden />
                <div className="flex-1">
                  <div className="tabular text-sm font-semibold">{e.title}</div>
                  {e.sub && <div className="text-xs capitalize text-mute">{e.sub}</div>}
                </div>
                <time className="text-xs text-mute tabular">{timeOf(e.at)}</time>
              </Card>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

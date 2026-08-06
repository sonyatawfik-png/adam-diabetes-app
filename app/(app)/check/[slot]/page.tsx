"use client";
import { RangePill } from "@/components/app/range-pill";
import { useToast } from "@/components/app/toaster";
import { Button } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/cn";
import { BOUNDS, classify, fromInput, mean, toDisplay, unitLabel } from "@/lib/medical";
import { mutate, readingsSince, todayISO, uid, useDB, type Context, type Slot } from "@/lib/store";
import { CloudSun, Droplet, Moon, NotebookPen, Sun, Sunset, Syringe, UtensilsCrossed, X } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { plainReadingLine, affirmation } from "@/lib/plain";
import Link from "next/link";
import { celebrate } from "@/components/app/confetti";
import { useMemo, useState } from "react";

const meta: Record<string, { icon: any; title: string; context: Context; tint: string }> = {
  morning: { icon: Sun, title: "Morning Check", context: "fasting", tint: "text-high" },
  lunch: { icon: CloudSun, title: "Lunch Check", context: "pre_meal", tint: "text-accent" },
  dinner: { icon: Sunset, title: "Dinner Check", context: "pre_meal", tint: "text-data" },
  bedtime: { icon: Moon, title: "Bedtime Check", context: "bedtime", tint: "text-[#7B6CF6]" },
  spot: { icon: Droplet, title: "Log Reading", context: "other", tint: "text-accent" }
};
const order: Slot[] = ["morning", "lunch", "dinner", "bedtime"];

export default function CheckScreen() {
  const { slot } = useParams<{ slot: string }>();
  const m = meta[slot] ?? meta.spot;
  const router = useRouter();
  const toast = useToast();
  const db = useDB();
  const s = db.settings;

  const [value, setValue] = useState("");
  const [showInsulin, setShowInsulin] = useState(false);
  const [showMeal, setShowMeal] = useState(false);
  const [showNote, setShowNote] = useState(false);
  const [units, setUnits] = useState("6");
  const [carbs, setCarbs] = useState("");
  const [mealDesc, setMealDesc] = useState("");
  const [note, setNote] = useState("");

  const mmol = useMemo(() => {
    const n = parseFloat(value);
    return isNaN(n) ? null : fromInput(n, s.unit);
  }, [value, s.unit]);
  const valid = mmol !== null && mmol >= BOUNDS.glucoseMmol.min && mmol <= BOUNDS.glucoseMmol.max;
  const isLow = mmol !== null && classify(mmol, s.targetLow, s.targetHigh) === "low";

  const context = useMemo(() => {
    const slotReadings = readingsSince(db, 7).filter(r => r.context === m.context).map(r => r.mmol);
    if (!slotReadings.length) return null;
    const when = { fasting: "at this time of morning", pre_meal: "around this meal", post_meal: "after meals", bedtime: "at bedtime", other: "lately", night: "overnight" }[m.context];
    return `Your usual number ${when}: ${toDisplay(mean(slotReadings), s.unit)} ${unitLabel(s.unit)} — just for context, not a target.`;
  }, [db, m.context, s.unit]);

  function save() {
    if (!valid || mmol === null) return;
    mutate(d => {
      const now = new Date().toISOString();
      d.readings.push({ id: uid(), takenAt: now, mmol: +mmol.toFixed(1), context: m.context, note: note || undefined });
      if (showInsulin && parseFloat(units) > 0)
        d.doses.push({ id: uid(), takenAt: now, kind: "bolus", brand: "NovoRapid", units: parseFloat(units) });
      if (showMeal && parseFloat(carbs) >= 0 && carbs !== "")
        d.meals.push({ id: uid(), eatenAt: now, mealType: slot === "spot" ? "snack" : slot, carbsG: parseFloat(carbs), description: mealDesc || undefined });
      if (order.includes(slot as Slot)) {
        const t = todayISO();
        d.checksDone[t] = Array.from(new Set([...(d.checksDone[t] ?? []), slot as Slot]));
      }
    });
    // Fourth check of the day → the day is complete. Confetti earned.
    const doneNow = (db.checksDone[todayISO()] ?? []).length + (order.includes(slot as Slot) ? 1 : 0);
    if (doneNow >= 4) celebrate();
    toast(affirmation(db.readings.length));
    router.push("/");
  }

  const done = db.checksDone[todayISO()] ?? [];
  const Icon = m.icon;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-base animate-fade-in">
      <div className="mx-auto max-w-lg px-5 pb-40 pt-5">
        {/* Header */}
        <div className="mb-2 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Icon className={cn("h-7 w-7", m.tint)} aria-hidden />
            <div>
              <h1 className="text-headline">{m.title}</h1>
              <p className="text-xs text-mute">Takes about 20 seconds — one number is all it needs</p>
            </div>
          </div>
          <button onClick={() => router.back()} aria-label="Close without saving"
            className="rounded-full p-2 text-mute hover:bg-raised hover:text-ink">
            <X className="h-6 w-6" />
          </button>
        </div>

        {/* Progress dots */}
        {slot !== "spot" && (
          <div className="mb-8 flex gap-2" aria-label={`${done.length} of 4 checks done today`}>
            {order.map(o => (
              <span key={o} className={cn("h-2 flex-1 rounded-full transition-colors",
                done.includes(o) ? "bg-accent" : o === slot ? "bg-accent/35" : "bg-overlay")} />
            ))}
          </div>
        )}

        {/* Glucose hero field */}
        <label htmlFor="glucose" className="text-xs font-semibold uppercase tracking-wider text-mute">Blood glucose</label>
        <div className="mt-2 flex items-end gap-3">
          <input id="glucose" inputMode="decimal" autoFocus placeholder={s.unit === "mmol" ? "0.0" : "0"}
            value={value} onChange={e => setValue(e.target.value.replace(/[^0-9.]/g, ""))}
            className="tabular w-44 border-0 bg-transparent text-display text-ink caret-accent outline-none placeholder:text-mute/30"
            aria-describedby="range-state" />
          <span className="pb-3 text-mute">{unitLabel(s.unit)}</span>
        </div>
        <div id="range-state" className="mt-2 min-h-14">
          {mmol !== null && valid && (
            <div className="space-y-1.5">
              <RangePill mmol={mmol} low={s.targetLow} high={s.targetHigh} />
              <p className="text-sm text-mute" aria-live="polite">{plainReadingLine(classify(mmol, s.targetLow, s.targetHigh))}</p>
            </div>
          )}
          {value && !valid && <span className="text-xs text-high">That looks outside the possible range — check the number.</span>}
        </div>

        {/* Hypo path: calm, concrete, never blocking. You first, log second. */}
        {isLow && (
          <Card className="mt-3 ring-1 ring-low/40 animate-pop" role="status">
            <CardBody className="space-y-2 text-sm leading-relaxed">
              <p><span className="font-semibold text-low">You come first — the log can wait.</span>{" "}
              The usual first aid (check what your care team advised for you) is about 15g of fast
              sugar — half a glass of juice or 3–4 glucose tablets — then re-check in 15 minutes.</p>
              <p className="text-xs text-mute">
                The full <Link href="/safety/hypo" className="font-semibold text-accent">step-by-step guide</Link> and <Link href="/safety/emergency" className="font-semibold text-accent">emergency screen</Link> are one tap away.
              </p>
            </CardBody>
          </Card>
        )}

        {/* Context line */}
        {context && <p className="mt-4 text-sm text-mute">{context}</p>}

        {/* Progressive disclosure rows */}
        <div className="mt-8 space-y-3">
          <Expandable open={showInsulin} onToggle={() => setShowInsulin(v => !v)} icon={Syringe} label="Insulin">
            <div className="flex items-center gap-3">
              <span className="text-sm text-mute">NovoRapid</span>
              <div className="ml-auto flex items-center gap-2">
                <Button size="icon" aria-label="Decrease units" onClick={() => setUnits(u => String(Math.max(0.5, (parseFloat(u) || 0) - 1)))}>−</Button>
                <span className="tabular w-14 text-center text-xl font-semibold">{units}<span className="ml-1 text-xs text-mute">u</span></span>
                <Button size="icon" aria-label="Increase units" onClick={() => setUnits(u => String((parseFloat(u) || 0) + 1))}>+</Button>
              </div>
            </div>
          </Expandable>
          <Expandable open={showMeal} onToggle={() => setShowMeal(v => !v)} icon={UtensilsCrossed} label="Meal">
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Input inputMode="numeric" placeholder="Carbs" value={carbs} onChange={e => setCarbs(e.target.value.replace(/[^0-9]/g, ""))} className="w-28" aria-label="Carbohydrates in grams" />
                <span className="text-sm text-mute">g carbs</span>
              </div>
              <Input placeholder="What did you eat? (optional)" value={mealDesc} onChange={e => setMealDesc(e.target.value)} />
              <div className="flex flex-wrap gap-2">
                {["Porridge + berries · 40g", "Chicken wrap · 55g"].map(r => (
                  <button key={r} onClick={() => { setCarbs(r.match(/(\d+)g/)?.[1] ?? ""); setMealDesc(r.split(" ·")[0]); }}
                    className="rounded-full bg-overlay px-3 py-1.5 text-xs text-mute ring-1 ring-hairline/10 hover:text-ink">{r}</button>
                ))}
              </div>
            </div>
          </Expandable>
          <Expandable open={showNote} onToggle={() => setShowNote(v => !v)} icon={NotebookPen} label="Note">
            <Input placeholder="Anything worth remembering…" value={note} onChange={e => setNote(e.target.value)} />
          </Expandable>
        </div>
      </div>

      {/* Docked save */}
      <div className="glass hairline-t fixed inset-x-0 bottom-0 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto max-w-lg">
          <Button variant="primary" size="lg" className="w-full" disabled={!valid} onClick={save}>
            {isLow ? "Save & close" : `Save ${m.title}`}
          </Button>
        </div>
      </div>
    </div>
  );
}

function Expandable({ open, onToggle, icon: Icon, label, children }:
  { open: boolean; onToggle: () => void; icon: any; label: string; children: React.ReactNode }) {
  return (
    <Card className={cn(open && "ring-1 ring-accent/25")}>
      <button onClick={onToggle} aria-expanded={open}
        className="flex min-h-[52px] w-full items-center gap-3 px-5 py-3 text-left">
        <Icon className={cn("h-5 w-5", open ? "text-accent" : "text-mute")} aria-hidden />
        <span className="flex-1 text-sm font-medium">{open ? label : `+ ${label}`}</span>
      </button>
      {open && <CardBody className="pt-0 animate-rise">{children}</CardBody>}
    </Card>
  );
}

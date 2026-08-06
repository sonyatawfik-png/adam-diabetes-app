"use client";
import { PageHeader } from "@/components/app/page-header";
import { useToast } from "@/components/app/toaster";
import { Card, CardBody } from "@/components/ui/card";
import { cn } from "@/lib/cn";
import { dayLabel, timeOf } from "@/lib/format";
import { mutate, uid, useDB } from "@/lib/store";
import Link from "next/link";
import { Activity, Bike, Dumbbell, Footprints, Waves } from "lucide-react";
import { useState } from "react";
import { celebrate } from "@/components/app/confetti";

const types = [
  { label: "Walk", icon: Footprints }, { label: "Gym", icon: Dumbbell },
  { label: "Cycle", icon: Bike }, { label: "Swim", icon: Waves }
];
const durations = [15, 30, 45, 60];
const intensities = ["light", "moderate", "vigorous"] as const;

export default function ExerciseScreen() {
  const db = useDB(); const toast = useToast();
  const [type, setType] = useState<string | null>(null);
  const [mins, setMins] = useState<number | null>(null);
  const week = db.exercise.filter(e => new Date(e.at).getTime() >= Date.now() - 7 * 86400000);
  const total = week.reduce((a, b) => a + b.minutes, 0);
  const goal = db.settings.exerciseGoalMin;
  const pct = Math.min(100, Math.round((total / goal) * 100));

  function save(intensity: typeof intensities[number]) {
    if (!type || !mins) return;
    if (total < goal && total + mins >= goal) celebrate();   // weekly goal crossed
    mutate(d => { d.exercise.push({ id: uid(), at: new Date().toISOString(), type, minutes: mins, intensity }); });
    toast(`${type} saved — ${mins} min`);
    setType(null); setMins(null);
  }

  return (
    <div>
      <PageHeader title="Exercise" sub={`${total} of ${goal} min this week`} />
      <div className="mb-5 h-2 w-full overflow-hidden rounded-full bg-overlay" role="img" aria-label={`${pct}% of weekly goal`}>
        <div className="h-full bg-accent transition-all duration-700" style={{ width: `${pct}%` }} />
      </div>

      {/* Three-tap flow */}
      <Card className="mb-5"><CardBody className="space-y-4">
        <div className="grid grid-cols-4 gap-2">
          {types.map(t => (
            <button key={t.label} onClick={() => setType(t.label)}
              className={cn("flex min-h-[72px] flex-col items-center justify-center gap-1.5 rounded-xl text-xs font-medium transition-all active:scale-95",
                type === t.label ? "bg-accent/15 text-accent ring-1 ring-accent/40" : "bg-overlay text-mute ring-1 ring-hairline/10")}>
              <t.icon className="h-5 w-5" aria-hidden />{t.label}
            </button>
          ))}
        </div>
        {type && (
          <div className="flex gap-2 animate-rise">
            {durations.map(d => (
              <button key={d} onClick={() => setMins(d)}
                className={cn("min-h-[44px] flex-1 rounded-xl text-sm font-semibold tabular transition-all",
                  mins === d ? "bg-accent/15 text-accent ring-1 ring-accent/40" : "bg-overlay text-mute ring-1 ring-hairline/10")}>
                {d}m
              </button>
            ))}
          </div>
        )}
        {type && mins && (
          <div className="flex gap-2 animate-rise">
            {intensities.map(i => (
              <button key={i} onClick={() => save(i)}
                className="min-h-[44px] flex-1 rounded-xl bg-accent text-sm font-semibold capitalize text-[#0E1116] transition-all active:scale-95">
                {i}
              </button>
            ))}
          </div>
        )}
      </CardBody></Card>

      <h2 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wider text-mute">Recent</h2>
      <Card>
        <ul>
          {[...db.exercise].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 8).map((e, i) => (
            <li key={e.id} className={cn("flex items-center gap-3 px-5 py-3", i > 0 && "hairline-t")}>
              <Activity className="h-4 w-4 text-data" aria-hidden />
              <span className="flex-1 text-sm">{e.type} · <span className="tabular">{e.minutes} min</span> · <span className="capitalize text-mute">{e.intensity}</span></span>
              <span className="text-xs text-mute">{dayLabel(e.at)} {timeOf(e.at)}</span>
            </li>
          ))}
        </ul>
      </Card>
      <p className="mt-4 px-1 text-xs text-mute">Exercise can lower glucose for hours — a check-in later can be useful.</p>
      {(() => {
        const today = new Date().toISOString().slice(0, 10);
        const steps = db.samples.find(s => s.type === "steps" && s.at.slice(0, 10) === today);
        const sleep = db.samples.find(s => s.type === "sleep" && s.at.slice(0, 10) === today);
        if (!steps && !sleep) return null;
        return (
          <Card>
            <CardBody className="text-sm">
              <div className="mb-1 text-xs font-semibold uppercase tracking-wider text-mute">From your phone</div>
              {steps && <span className="mr-4 tabular font-semibold">{steps.value.toLocaleString()} <span className="text-xs font-normal text-mute">steps today</span></span>}
              {sleep && <span className="tabular font-semibold">{sleep.value}h <span className="text-xs font-normal text-mute">sleep last night</span></span>}
              <Link href="/health" className="mt-1 block text-xs font-semibold text-accent">Health connections →</Link>
            </CardBody>
          </Card>
        );
      })()}
    </div>
  );
}

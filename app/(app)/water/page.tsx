"use client";
import { PageHeader } from "@/components/app/page-header";
import { useToast } from "@/components/app/toaster";
import { Button } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { mutate, uid, useDB } from "@/lib/store";
import { GlassWater } from "lucide-react";
import { celebrate } from "@/components/app/confetti";

export default function WaterScreen() {
  const db = useDB(); const toast = useToast();
  const today = new Date().toISOString().slice(0, 10);
  const total = db.water.filter(w => w.at.slice(0, 10) === today).reduce((a, b) => a + b.ml, 0);
  const goal = db.settings.waterGoalMl;
  const pct = Math.min(100, Math.round((total / goal) * 100));

  function add(ml: number) {
    // Crossing the goal line (not already past it) is the celebration moment.
    if (total < goal && total + ml >= goal) celebrate();
    mutate(d => { d.water.push({ id: uid(), at: new Date().toISOString(), ml }); });
    toast(`${Math.min(goal, total + ml).toLocaleString()} of ${goal.toLocaleString()} ml`);
  }

  return (
    <div>
      <PageHeader title="Water" sub="A tally, not a tracker" />
      <Card className="mb-5">
        <CardBody className="flex flex-col items-center py-8">
          <div className="relative flex h-40 w-28 items-end justify-center overflow-hidden rounded-b-3xl rounded-t-xl ring-2 ring-data/40" aria-hidden>
            <div className="absolute bottom-0 w-full bg-data/70 transition-all duration-700 ease-out" style={{ height: `${pct}%` }} />
            <GlassWater className="absolute top-3 h-6 w-6 text-data/60" />
          </div>
          <div className="mt-4 text-center" aria-live="polite">
            <span className="tabular text-3xl font-semibold">{total.toLocaleString()}</span>
            <span className="text-mute"> of {goal.toLocaleString()} ml</span>
            <div className="text-xs text-mute">{pct}% of today&apos;s goal</div>
          </div>
        </CardBody>
      </Card>
      <div className="grid grid-cols-3 gap-3">
        <Button size="lg" onClick={() => add(250)}>+250 ml</Button>
        <Button size="lg" onClick={() => add(500)}>+500 ml</Button>
        <Button size="lg" onClick={() => add(750)}>+750 ml</Button>
      </div>
    </div>
  );
}

"use client";
/**
 * Achievements — the trophy case, plus the daily streak front and centre.
 * Locked items show what they take: goals people can see are goals people chase.
 */
import { PageHeader } from "@/components/app/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { ACHIEVEMENTS, currentStreak } from "@/lib/achievements";
import { cn } from "@/lib/cn";
import { useDB } from "@/lib/store";
import { Flame } from "lucide-react";

export default function AchievementsScreen() {
  const db = useDB();
  const streak = currentStreak(db);
  const earned = ACHIEVEMENTS.filter(a => a.earned(db)).length;

  return (
    <div className="space-y-5">
      <PageHeader title="Achievements" sub={`${earned} of ${ACHIEVEMENTS.length} earned`} />

      <Card className="ring-1 ring-high/25">
        <CardBody className="flex items-center gap-4">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-high/15">
            <Flame className="h-7 w-7 text-high" aria-hidden />
          </span>
          <div>
            <div className="tabular text-3xl font-semibold leading-none">{streak}<span className="ml-1.5 text-sm font-medium text-mute">day{streak === 1 ? "" : "s"}</span></div>
            <div className="mt-1 text-xs text-mute">One reading a day keeps it going — and a missed day just means a fresh start, not a failure.</div>
          </div>
        </CardBody>
      </Card>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {ACHIEVEMENTS.map((a, i) => {
          const got = a.earned(db);
          return (
            <Card key={a.id} className={cn("animate-rise", !got && "opacity-55")} style={{ animationDelay: `${i * 40}ms` }}>
              <CardBody className="flex flex-col items-center gap-1.5 py-5 text-center">
                <span className={cn("text-3xl", !got && "grayscale")} aria-hidden>{a.icon}</span>
                <div className="text-sm font-semibold">{a.title}</div>
                <div className="text-[11px] leading-snug text-mute">{a.desc}</div>
                <span className={cn("mt-1 rounded-full px-2 py-0.5 text-[10px] font-bold",
                  got ? "bg-inrange/15 text-inrange" : "bg-overlay text-mute")}>
                  {got ? "EARNED" : "NOT YET"}
                </span>
              </CardBody>
            </Card>
          );
        })}
      </div>
      <p className="px-1 text-xs text-mute">Achievements come from your own log — nothing to buy, nothing to share unless you want to.</p>
    </div>
  );
}

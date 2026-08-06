"use client";
import { useMemo } from "react";
import { KpiCard } from "@/components/app/kpi-card";
import { RangePill } from "@/components/app/range-pill";
import { TirBar } from "@/components/app/tir-bar";
import { Card, CardBody } from "@/components/ui/card";
import { greeting, relTime } from "@/lib/format";
import { classify, mean, timeInRange, toDisplay, unitLabel } from "@/lib/medical";
import { latestReading, mutate, nextSlot, readingsSince, useDB } from "@/lib/store";
import { BookOpen, CalendarClock, CheckCircle2, ChevronRight, CloudSun, FileText, Flame, Info, Moon, Pill, Sparkles, Sun, Sunset, TriangleAlert, X } from "lucide-react";
import { useInsights } from "@/lib/intelligence/use-insights";
import { currentStreak } from "@/lib/achievements";
import { inventoryHealth } from "@/lib/inventory";
import { allObservations } from "@/lib/assistant/observations";
import { plainReadingLine } from "@/lib/plain";
import type { Severity } from "@/lib/intelligence/alerts";
import Link from "next/link";
import { TrendMini } from "@/components/charts/trend-mini";

const slotMeta = {
  morning: { icon: Sun, label: "Morning check", hint: "usually around 7:30" },
  lunch: { icon: CloudSun, label: "Lunch check", hint: "usually around 12:30" },
  dinner: { icon: Sunset, label: "Dinner check", hint: "usually around 18:30" },
  bedtime: { icon: Moon, label: "Bedtime check", hint: "usually around 22:00" }
} as const;

export default function Dashboard() {
  const db = useDB();
  const s = db.settings;
  const latest = latestReading(db);
  const week = readingsSince(db, 7).map(r => r.mmol);
  const tir = timeInRange(week, s.targetLow, s.targetHigh);
  const avg = mean(week);
  const hypos = week.filter(v => v < s.targetLow).length;
  const slot = nextSlot(db);
  // Derived work is memoized on the store snapshot — the dashboard re-renders
  // on every store change, but only recomputes when the data actually did.
  const medHealth = useMemo(() => inventoryHealth(db), [db]);
  const topObservation = useMemo(
    () => (s.assistantOnDashboard !== false ? allObservations(db)[0] : undefined),
    [db, s.assistantOnDashboard]);
  const lastW = [...db.weights].sort((a, b) => b.at.localeCompare(a.at))[0];
  const lastBp = [...db.bps].sort((a, b) => b.at.localeCompare(a.at))[0];

  // Live rules engine: urgent + attention + info on the dashboard, capped at
  // five so the list stays a list, not a wall. Positives get their own card.
  const insights = useInsights();
  const attention = insights.filter(i => i.severity !== "positive").slice(0, 5);
  const positives = insights.filter(i => i.severity === "positive").slice(0, 2);
  const sevIcon: Record<Severity, any> = { urgent: TriangleAlert, attention: TriangleAlert, info: CalendarClock, positive: Sparkles };
  const sevTone: Record<Severity, string> = { urgent: "text-low", attention: "text-high", info: "text-accent", positive: "text-inrange" };

  return (
    <div className="space-y-4">
      <header className="animate-rise flex items-start justify-between gap-3">
        <div>
          <h1 className="text-title">{slot ? greeting(s.name) : "All done for today"}</h1>
          <p className="text-sm text-mute">{new Date().toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" })}</p>
        </div>
        {currentStreak(db) >= 2 && (
          <Link href="/achievements" aria-label={`${currentStreak(db)} day streak — view achievements`}
            className="flex items-center gap-1 rounded-full bg-high/12 px-3 py-1.5 text-sm font-bold text-high ring-1 ring-high/25">
            <Flame className="h-4 w-4" aria-hidden />{currentStreak(db)}
          </Link>
        )}
      </header>

      {/* First-open welcome — dismissible, links to the Guide */}
      {!db.welcomeSeen && (
        <Card className="animate-rise ring-1 ring-accent/30">
          <CardBody className="relative space-y-2 pr-10 text-sm leading-relaxed">
            <button aria-label="Dismiss welcome" onClick={() => mutate(d => { d.welcomeSeen = true; })}
              className="absolute right-3 top-3 rounded-full p-1.5 text-mute hover:bg-overlay hover:text-ink">
              <X className="h-4 w-4" />
            </button>
            <p className="text-headline">Hi {s.name} — glad you're here.</p>
            <p className="text-mute">This app is a notebook that pays attention: it remembers your
              numbers so you don't have to, and turns them into something your doctor can use.
              One reading at a time is the whole job.</p>
            <Link href="/guide" onClick={() => mutate(d => { d.welcomeSeen = true; })}
              className="inline-flex items-center gap-1.5 font-semibold text-accent">
              <BookOpen className="h-4 w-4" aria-hidden /> The one-minute guide
            </Link>
          </CardBody>
        </Card>
      )}

      {/* Next Check — the primary object */}
      {slot ? (
        <Link href={`/check/${slot}`} className="block animate-rise" style={{ animationDelay: "40ms" }}>
          <Card className="ring-1 ring-accent/30 transition-transform active:scale-[0.985]">
            <CardBody className="flex items-center gap-4">
              {(() => { const I = slotMeta[slot].icon; return <I className="h-8 w-8 text-accent" aria-hidden />; })()}
              <div className="flex-1">
                <div className="text-headline">{slotMeta[slot].label}</div>
                <div className="text-sm text-mute">{slotMeta[slot].hint} · takes 20 seconds</div>
              </div>
              <ChevronRight className="h-5 w-5 text-mute" aria-hidden />
            </CardBody>
          </Card>
        </Link>
      ) : (
        <Card className="animate-rise ring-1 ring-inrange/30">
          <CardBody className="flex items-center gap-3">
            <CheckCircle2 className="h-6 w-6 text-inrange" aria-hidden />
            <div className="flex-1 text-headline">Day complete</div>
            <Link href="/day" className="text-sm font-medium text-accent">See timeline →</Link>
          </CardBody>
        </Card>
      )}

      {/* Hero: latest reading + weekly TIR */}
      {latest && (
        <Card className="animate-rise" style={{ animationDelay: "80ms" }}>
          <CardBody className="flex flex-col gap-5 sm:flex-row sm:items-center">
            <div className="flex-1" aria-label={`Latest reading ${toDisplay(latest.mmol, s.unit)} ${unitLabel(s.unit)}, ${classify(latest.mmol, s.targetLow, s.targetHigh) === "in" ? "in range" : classify(latest.mmol, s.targetLow, s.targetHigh)}, ${relTime(latest.takenAt)}`}>
              <div className="text-xs font-semibold uppercase tracking-wider text-mute">Latest reading</div>
              <div className="mt-1 flex items-end gap-2">
                <span className="tabular text-display">{toDisplay(latest.mmol, s.unit)}</span>
                <span className="pb-2 text-sm text-mute">{unitLabel(s.unit)}</span>
              </div>
              <div className="mt-2 flex items-center gap-2">
                <RangePill mmol={latest.mmol} low={s.targetLow} high={s.targetHigh} />
                <span className="text-xs text-mute">{relTime(latest.takenAt)}</span>
              </div>
              <p className="mt-1.5 text-sm text-mute">{plainReadingLine(classify(latest.mmol, s.targetLow, s.targetHigh))}</p>
            </div>
            <div className="flex-1">
              <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-mute">Time in your zone · 7 days</div>
              <TirBar {...tir} />
            </div>
          </CardBody>
        </Card>
      )}

      {/* KPI band */}
      <div className="grid grid-cols-2 gap-3 animate-rise sm:grid-cols-4" style={{ animationDelay: "120ms" }}>
        <KpiCard label="Typical reading" value={`${toDisplay(avg, s.unit)}`} caption="your average this week" href="/insights" />
        <KpiCard label="Lows this week" value={String(hypos)} caption={hypos ? "worth a look, not a worry" : "none — a steady week"} href="/day" accent={hypos ? "text-low" : undefined} className={hypos ? "ring-1 ring-low/30" : ""} />
        <KpiCard label="Weight" value={lastW ? `${lastW.kg} kg` : "—"} caption="heading the right way" href="/weight" accent="text-data" />
        <KpiCard label="Blood pressure" value={lastBp ? `${lastBp.sys}/${lastBp.dia}` : "—"} caption={lastBp ? relTime(lastBp.at) : ""} href="/bp" accent="text-data" />
      </div>

      {/* The assistant's one thing worth saying right now */}
      {topObservation && (
        <Link href="/assistant" className="block animate-rise" style={{ animationDelay: "120ms" }}>
          <Card className="transition-transform active:scale-[0.99]">
            <CardBody className="flex items-start gap-3">
              <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden />
              <div className="flex-1 text-sm leading-relaxed">
                {topObservation.text}
                <span className="mt-0.5 block text-xs font-semibold text-accent">Ask me more →</span>
              </div>
            </CardBody>
          </Card>
        </Link>
      )}

      {/* Medication supply */}
      {medHealth.tracked.length > 0 && (
        <Link href="/meds/inventory" className="block animate-rise" style={{ animationDelay: "140ms" }}>
          <Card className={`transition-transform active:scale-[0.99] ${medHealth.counts.urgent + medHealth.counts.expired > 0 ? "ring-1 ring-low/30" : medHealth.counts.low > 0 ? "ring-1 ring-high/30" : ""}`}>
            <CardBody className="flex items-center gap-3">
              <Pill className="h-5 w-5 shrink-0 text-accent" aria-hidden />
              <div className="flex-1 text-sm">
                <span className="font-medium">Medication supply</span>
                <span className="block text-xs text-mute">
                  {medHealth.counts.urgent + medHealth.counts.expired > 0
                    ? `${medHealth.counts.urgent + medHealth.counts.expired} need${medHealth.counts.urgent + medHealth.counts.expired === 1 ? "s" : ""} attention now`
                    : medHealth.counts.low > 0
                    ? `${medHealth.counts.low} running low`
                    : "All stocked"}
                  {medHealth.nextRefill && ` · next refill: ${medHealth.nextRefill.med.name} in ~${medHealth.nextRefill.stock.daysLeft}d`}
                </span>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-mute" aria-hidden />
            </CardBody>
          </Card>
        </Link>
      )}

      {/* 14-day chart */}
      <Link href="/graphs" className="block animate-rise" style={{ animationDelay: "160ms" }}>
        <Card className="transition-transform active:scale-[0.99]">
          <CardBody>
            <div className="mb-2 flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-mute">
              Last 14 days <ChevronRight className="h-3.5 w-3.5" aria-hidden />
            </div>
            <TrendMini />
          </CardBody>
        </Card>
      </Link>

      {/* Attention */}
      <section className="animate-rise" style={{ animationDelay: "200ms" }} aria-label="Needs attention">
        <h2 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wider text-mute">Attention</h2>
        {attention.length === 0 ? (
          <p className="px-1 text-sm text-mute">Nothing needs your attention.</p>
        ) : (
          <Card>
            <ul>
              {attention.map((a, i) => {
                const Icon = sevIcon[a.severity];
                return (
                  <li key={a.id} className={i > 0 ? "hairline-t" : ""}>
                    <Link href={a.href} className="flex min-h-[52px] items-center gap-3 px-5 py-3 transition-colors hover:bg-overlay">
                      <Icon className={`h-5 w-5 shrink-0 ${sevTone[a.severity]}`} aria-hidden />
                      <span className="flex-1 text-sm">
                        <span className="font-medium">{a.title}</span>
                        <span className="block text-xs text-mute">{a.body}</span>
                      </span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-mute" aria-hidden />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Card>
        )}
        {positives.length > 0 && (
          <Card className="mt-3 ring-1 ring-inrange/25">
            <ul>
              {positives.map((a, i) => (
                <li key={a.id} className={i > 0 ? "hairline-t" : ""}>
                  <Link href={a.href} className="flex min-h-[48px] items-center gap-3 px-5 py-3 transition-colors hover:bg-overlay">
                    <Sparkles className="h-5 w-5 shrink-0 text-inrange" aria-hidden />
                    <span className="flex-1 text-sm font-medium">{a.title}</span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-mute" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </section>

      <Link href="/reports/doctor" className="block animate-rise" style={{ animationDelay: "240ms" }}>
        <Card className="transition-transform active:scale-[0.99]">
          <CardBody className="flex items-center gap-3">
            <FileText className="h-5 w-5 text-accent" aria-hidden />
            <span className="flex-1 text-sm font-medium">Doctor Summary — appointment-ready in two taps</span>
            <ChevronRight className="h-4 w-4 text-mute" aria-hidden />
          </CardBody>
        </Card>
      </Link>
    </div>
  );
}

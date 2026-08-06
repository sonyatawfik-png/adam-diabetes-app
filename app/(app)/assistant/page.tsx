"use client";
/**
 * The assistant — a conversation about Adam's own numbers.
 * Chips ask the questions everyone actually has; answers are computed, not
 * generated, so every sentence is checkable. Free-text appears only when
 * the deployment enables it, with its privacy note stated before first use.
 */
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { QUESTIONS, allObservations, type Observation } from "@/lib/assistant/observations";
import { glucoseStats } from "@/lib/reports/data";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { cn } from "@/lib/cn";
import { useDB } from "@/lib/store";
import { CalendarClock, Lightbulb, Loader2, Send, Sparkles, TrendingUp } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";

type Bubble = { role: "user" | "assistant"; text: string; href?: string };

const TONE_ICON = { win: TrendingUp, note: Lightbulb, nudge: Sparkles, upcoming: CalendarClock } as const;

export default function AssistantScreen() {
  const db = useDB();
  const [thread, setThread] = useState<Bubble[]>([]);
  const [freeText, setFreeText] = useState(false);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const observations = useMemo(() => allObservations(db), [db]);

  useEffect(() => {
    if (isSupabaseConfigured()) {
      fetch("/api/assistant").then(r => r.json()).then(d => setFreeText(Boolean(d?.available))).catch(() => {});
    }
  }, []);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [thread]);

  function ask(id: string) {
    const question = QUESTIONS.find(x => x.id === id)!;
    const answers = question.answer(db);
    setThread(t => [...t, { role: "user", text: question.label },
      ...answers.map(a => ({ role: "assistant" as const, text: a.text, href: a.href }))]);
  }

  /** Free-text path — aggregates only; the raw log never leaves the device. */
  async function askFree() {
    const question = q.trim(); if (!question || busy) return;
    setQ(""); setBusy(true);
    setThread(t => [...t, { role: "user", text: question }]);
    const g14 = glucoseStats(db, 14);
    const summary = [
      `14-day glucose: mean ${g14.avg} mmol/L, ${g14.count} readings, TIR ${g14.tir.inRange}% (below ${g14.tir.below}%, above ${g14.tir.above}%), target ${db.settings.targetLow}-${db.settings.targetHigh} mmol/L.`,
      `Current observations: ${observations.slice(0, 5).map(o => o.text).join(" ")}`
    ].join("\n");
    try {
      const res = await fetch("/api/assistant", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, summary })
      });
      const data = await res.json();
      setThread(t => [...t, { role: "assistant", text: data.answer ?? data?.error?.message ?? "Try again shortly." }]);
    } catch {
      setThread(t => [...t, { role: "assistant", text: "I couldn't reach the assistant service — the question chips above always work, even offline." }]);
    }
    setBusy(false);
  }

  return (
    <div className="flex min-h-[70dvh] flex-col">
      <PageHeader title="Assistant" back={false} sub="I describe your data — decisions stay with you and your care team" />

      {/* Today's observations open the conversation */}
      {thread.length === 0 && (
        <Card className="mb-4">
          <CardBody className="space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-mute">What I&apos;m noticing today</div>
            {observations.slice(0, 3).map((o, i) => <ObsLine key={i} o={o} />)}
            {observations.length === 0 && (
              <p className="text-sm text-mute">Nothing to report yet — a few days of logging gives me something to say.</p>
            )}
          </CardBody>
        </Card>
      )}

      {/* The conversation */}
      <div className="flex-1 space-y-3" role="log" aria-label="Conversation">
        {thread.map((b, i) => (
          <div key={i} className={cn("flex", b.role === "user" ? "justify-end" : "justify-start")}>
            <div className={cn("max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed animate-rise",
              b.role === "user" ? "rounded-br-md bg-accent text-[#0E1116]" : "rounded-bl-md bg-raised")}>
              {b.text}
              {b.href && <Link href={b.href} className="mt-1 block text-xs font-semibold text-accent">Have a look →</Link>}
            </div>
          </div>
        ))}
        {busy && <div className="flex justify-start"><div className="rounded-2xl rounded-bl-md bg-raised px-4 py-3"><Loader2 className="h-4 w-4 animate-spin text-mute" /></div></div>}
        <div ref={endRef} />
      </div>

      {/* Question chips — always available, even offline */}
      <div className="sticky bottom-20 mt-4 space-y-3 bg-base/80 pb-1 pt-2 backdrop-blur">
        <div className="flex flex-wrap gap-2">
          {QUESTIONS.map(question => (
            <button key={question.id} onClick={() => ask(question.id)}
              className="rounded-full bg-raised px-3.5 py-2 text-xs font-medium ring-1 ring-white/5 transition-transform active:scale-95">
              {question.label}
            </button>
          ))}
        </div>
        {freeText && (
          <div className="flex gap-2">
            <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Or ask in your own words…"
              aria-label="Ask the assistant" onKeyDown={e => e.key === "Enter" && askFree()} />
            <Button variant="primary" size="icon" aria-label="Send" disabled={busy || !q.trim()} onClick={askFree}>
              <Send className="h-4 w-4" />
            </Button>
          </div>
        )}
        <p className="px-1 text-[11px] leading-relaxed text-mute">
          I can only describe what&apos;s in your log. Anything about doses, medications or symptoms belongs
          to your care team — and I&apos;ll say so every time.
          {freeText && " Typed questions travel with a summary of your figures (never the raw log) to answer them."}
        </p>
      </div>
    </div>
  );
}

function ObsLine({ o }: { o: Observation }) {
  const Icon = TONE_ICON[o.tone];
  return (
    <div className="flex items-start gap-2.5 text-sm leading-relaxed">
      <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", o.tone === "win" ? "text-inrange" : o.tone === "nudge" ? "text-high" : "text-accent")} aria-hidden />
      <span>{o.text}{o.href && <Link href={o.href} className="ml-1.5 text-xs font-semibold text-accent">→</Link>}</span>
    </div>
  );
}

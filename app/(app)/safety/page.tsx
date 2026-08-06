"use client";
/**
 * Safety Centre — the hub. Calm by design: this is preparation, not alarm.
 * The emergency screen gets the most visual weight (it's the one a helper
 * needs); guides and reviews sit beneath; safety alerts appear only when
 * they exist, worded as housekeeping rather than warning.
 */
import { PageHeader } from "@/components/app/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { useInsights } from "@/lib/intelligence/use-insights";
import { cn } from "@/lib/cn";
import { useDB } from "@/lib/store";
import { CalendarCheck2, ChevronRight, ClipboardList, LifeBuoy, Pill, ShieldCheck, TrendingDown, TrendingUp } from "lucide-react";
import Link from "next/link";

const SAFETY_KINDS = new Set(["hypo_pattern", "hyper_pattern", "missed_medication", "med_overdue", "stock_low", "stock_urgent", "med_expired", "screening_due"]);

export default function SafetyCentre() {
  const db = useDB();
  const insights = useInsights().filter(i => SAFETY_KINDS.has(i.kind));

  const items = [
    { href: "/safety/plan", icon: ClipboardList, title: "My Safety Plan", desc: "Who to call, where to go, what helpers should know — in your words" },
    { href: "/safety/hypo", icon: TrendingDown, title: "If glucose is low", desc: "The calm step-by-step, ready before it's needed" },
    { href: "/safety/hyper", icon: TrendingUp, title: "If glucose is high", desc: "What it can mean and when to check in with your team" },
    { href: "/safety/meds", icon: Pill, title: "Medication safety", desc: "Doses, timing, stock and anything missed — one honest page" },
    { href: "/safety/appointments", icon: CalendarCheck2, title: "Appointments & checks", desc: "Visits, blood tests, eyes, feet, scripts and vaccinations" }
  ];

  return (
    <div className="space-y-4">
      <PageHeader title="Safety Centre" back={false} sub="Prepared, not worried — everything in one calm place" />

      {/* The screen a helper needs — biggest and first */}
      <Link href="/safety/emergency" className="block">
        <Card className="ring-1 ring-low/25 transition-transform active:scale-[0.99]">
          <CardBody className="flex items-center gap-4 py-5">
            <LifeBuoy className="h-8 w-8 shrink-0 text-low" aria-hidden />
            <div className="flex-1">
              <div className="text-headline">Emergency information</div>
              <div className="text-xs text-mute">Large buttons, plain words — made for whoever is helping you</div>
            </div>
            <ChevronRight className="h-5 w-5 shrink-0 text-mute" aria-hidden />
          </CardBody>
        </Card>
      </Link>

      {/* Safety housekeeping — only when there's something to say */}
      {insights.length > 0 && (
        <Card>
          <CardBody className="space-y-2.5">
            <div className="text-xs font-semibold uppercase tracking-wider text-mute">Worth a look</div>
            {insights.slice(0, 3).map(i => (
              <Link key={i.id} href={i.href ?? "/safety"} className="block text-sm leading-relaxed">
                {i.title}
                <span className="block text-xs text-mute">{i.body} {i.kind.includes("pattern") && "Your care team is the right person for patterns like this."}</span>
              </Link>
            ))}
          </CardBody>
        </Card>
      )}

      <Card>
        {items.map((it, i) => (
          <Link key={it.href} href={it.href}
            className={cn("flex min-h-[64px] items-center gap-3 px-5 py-3.5 hover:bg-overlay", i > 0 && "hairline-t")}>
            <it.icon className="h-5 w-5 shrink-0 text-accent" aria-hidden />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium">{it.title}</div>
              <div className="text-xs text-mute">{it.desc}</div>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-mute" aria-hidden />
          </Link>
        ))}
      </Card>

      <Card><CardBody className="flex items-start gap-3 text-xs leading-relaxed text-mute">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden />
        <span>GlucoTrack supports diabetes self-management. It is not a substitute for professional
        medical advice, and nothing here replaces your care team&apos;s guidance.
        <strong className="text-ink"> In an emergency, call 000</strong> (or your local emergency number).
        Everything in the Safety Centre works offline.</span>
      </CardBody></Card>
    </div>
  );
}

"use client";
/**
 * Low glucose guide — written to be read twice: calmly today, and quickly
 * on a hard day. Numbered steps, big text, no jargon, no drama. The steps
 * are standard first aid (the 15/15 rule) with the standing note to follow
 * whatever Adam's own care team has advised.
 */
import { PageHeader } from "@/components/app/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { LifeBuoy } from "lucide-react";
import Link from "next/link";

const STEPS: { n: string; title: string; body: string }[] = [
  { n: "1", title: "Stop and sit down", body: "Whatever you're doing can wait. If you're driving, pull over first." },
  { n: "2", title: "Have about 15g of fast sugar", body: "Half a glass of juice or soft drink (not diet) · 3–4 glucose tablets · 1 tablespoon of honey · 6–7 jelly beans. Whichever is closest." },
  { n: "3", title: "Wait 15 minutes", body: "It's tempting to keep eating — the sugar genuinely needs the full 15 minutes to work. Stay put; company helps." },
  { n: "4", title: "Check again", body: "Still below your zone? Repeat step 2 and wait another 15. Back in your zone? Have a small proper snack if your next meal is a while away." },
  { n: "5", title: "Log it when you're able", body: "You first, the log second — a note afterwards helps spot what led to it." }
];

export default function HypoGuide() {
  return (
    <div className="space-y-4">
      <PageHeader title="If glucose is low" sub="Worth reading once on a calm day — it reads fast on a hard one" />

      <Card><CardBody className="text-sm leading-relaxed">
        <span className="font-semibold">How a low can feel:</span> shaky, sweaty, suddenly hungry,
        foggy or irritable, heart beating quickly, tingling lips. Any of these? Treat it as a low
        and check when you can — <span className="font-semibold">acting early is always right.</span>
      </CardBody></Card>

      <Card>
        {STEPS.map((s2, i) => (
          <CardBody key={s2.n} className={i > 0 ? "hairline-t" : ""}>
            <div className="flex gap-4">
              <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent/15 text-lg font-bold text-accent">{s2.n}</span>
              <div>
                <div className="text-headline">{s2.title}</div>
                <p className="mt-0.5 text-sm leading-relaxed text-mute">{s2.body}</p>
              </div>
            </div>
          </CardBody>
        ))}
      </Card>

      <Card className="ring-1 ring-low/30"><CardBody className="space-y-2 text-sm leading-relaxed">
        <div className="flex items-center gap-2 font-semibold text-low"><LifeBuoy className="h-4 w-4" aria-hidden /> Get urgent help if…</div>
        <p>…you can&apos;t safely swallow, you&apos;re not improving after two rounds, you feel like you might
        pass out, or someone finds you confused or unconscious. That&apos;s a <strong>call 000</strong> situation —
        no hesitation, no embarrassment. Whoever is helping can open your{" "}
        <Link href="/safety/emergency" className="font-semibold text-accent">emergency screen</Link>.</p>
      </CardBody></Card>

      <p className="px-1 text-xs leading-relaxed text-mute">
        These are the standard first-aid steps. If your care team has given you a different plan,
        theirs wins — this page never changes what they've prescribed, and it never will.
      </p>
    </div>
  );
}

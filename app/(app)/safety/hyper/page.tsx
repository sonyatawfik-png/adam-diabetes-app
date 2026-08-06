"use client";
/**
 * High glucose guide — the calmer cousin. Highs are common, usually
 * explainable, and rarely urgent; the guide's job is context, hydration,
 * monitoring, and a clear (unfrightening) line for when to call someone.
 * No diagnosis anywhere: causes are possibilities, not conclusions.
 */
import { PageHeader } from "@/components/app/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { Droplets, PhoneCall, Repeat } from "lucide-react";

export default function HyperGuide() {
  return (
    <div className="space-y-4">
      <PageHeader title="If glucose is high" sub="Common, usually explainable, and worth understanding calmly" />

      <Card><CardBody className="space-y-2 text-sm leading-relaxed">
        <p><span className="font-semibold">How it can feel:</span> thirstier than usual, more trips to
        the bathroom, tired or foggy, blurry vision, a headache. Often it doesn&apos;t feel like anything —
        which is exactly why the checks matter.</p>
        <p><span className="font-semibold">Things that commonly sit behind a high:</span> a bigger or
        more carb-heavy meal, a missed dose, stress or poor sleep, being unwell (even a cold), healing
        after surgery, some medications. One high reading is information, not a verdict — the pattern
        over days is what counts, and only your care team can say what yours means.</p>
      </CardBody></Card>

      <Card>
        <CardBody className="flex items-start gap-3">
          <Droplets className="mt-0.5 h-5 w-5 shrink-0 text-data" aria-hidden />
          <p className="text-sm leading-relaxed"><span className="font-semibold">Drink water.</span> High
          glucose dehydrates quietly. Keep sipping through the day — water is the one thing on this
          page that helps immediately and can&apos;t be overdone within reason.</p>
        </CardBody>
        <CardBody className="hairline-t flex items-start gap-3">
          <Repeat className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden />
          <p className="text-sm leading-relaxed"><span className="font-semibold">Check a little more often.</span> While
          it&apos;s running high, an extra check or two (and a note about food, stress or illness) turns a
          worrying blur into a clear story for your next appointment.</p>
        </CardBody>
      </Card>

      <Card><CardBody className="space-y-2 text-sm leading-relaxed">
        <div className="flex items-center gap-2 font-semibold"><PhoneCall className="h-4 w-4 text-accent" aria-hidden /> When to check in with your team</div>
        <p>If readings stay above your zone for a few days running, if you&apos;re unwell, or if you&apos;re
        simply unsure — call your GP or diabetes educator. That&apos;s not overreacting; it&apos;s exactly what
        they&apos;re there for, and they would rather hear from you early.</p>
        <p className="text-mute">Urgent assessment is appropriate if a high comes with vomiting, deep or
        rapid breathing, stomach pain, drowsiness or confusion — especially while unwell. Trust the
        person in front of you: if they look really unwell, treat it as urgent.</p>
      </CardBody></Card>

      <p className="px-1 text-xs text-mute">
        This page explains — it never diagnoses, and it never changes your medication plan. Doses stay
        between you and your care team, always.
      </p>
    </div>
  );
}

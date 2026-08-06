"use client";
/**
 * The Guide — for the days when everything feels like a lot.
 * Written for someone brand new to diabetes: plain words, short sections,
 * concrete first-aid basics, and a clear line about what this app is
 * (a notebook that pays attention) and isn't (a doctor).
 */
import { PageHeader } from "@/components/app/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { BookOpen, Droplet, HeartHandshake, LifeBuoy, TrendingDown, TrendingUp } from "lucide-react";
import Link from "next/link";

export default function GuideScreen() {
  return (
    <div className="space-y-4">
      <PageHeader title="How this works" sub="The one-minute version, whenever you need it" />

      <Card className="ring-1 ring-accent/25">
        <CardBody className="space-y-2 text-sm leading-relaxed">
          <p className="flex items-start gap-2"><BookOpen className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden />
            <span><strong>This app is a notebook, not a doctor.</strong> It remembers your numbers,
            notices patterns, and turns everything into a tidy page for your care team.
            It will never tell you how much insulin to take — that's between you and them.</span></p>
        </CardBody>
      </Card>

      <Card><CardBody className="space-y-3 text-sm leading-relaxed">
        <h2 className="text-headline">Your whole routine is three things</h2>
        <p><strong>1. Check.</strong> Four quick glucose readings a day — morning, lunch, dinner, bedtime.
          Each one takes about 20 seconds. The app reminds you, and skipping one isn't a crisis.</p>
        <p><strong>2. Log as you go.</strong> Insulin when you take it, roughly what you ate.
          "Roughly" is genuinely fine — a guess written down beats a perfect number forgotten.</p>
        <p><strong>3. Show your doctor.</strong> Before an appointment, open Reports and print the GP
          Summary. It speaks fluent doctor so you don't have to.</p>
      </CardBody></Card>

      <Card><CardBody className="space-y-2 text-sm leading-relaxed">
        <h2 className="flex items-center gap-2 text-headline"><TrendingDown className="h-5 w-5 text-low" aria-hidden /> If a number is low</h2>
        <p>Low blood sugar can feel shaky, sweaty, or foggy. The usual first aid — check what your
          care team advised for you — is the <strong>15/15 rule</strong>: have about 15 grams of
          fast-acting sugar (half a glass of juice, 3–4 glucose tablets, a tablespoon of honey),
          wait 15 minutes, and check again. Repeat if you're still low.</p>
        <p>Log it when you're able — the log can wait; you come first. If you ever feel unsafe or
          it isn't coming up, that's what the <Link href="/profile" className="font-semibold text-accent">Emergency card</Link> and the people on it are for.</p>
      </CardBody></Card>

      <Card><CardBody className="space-y-2 text-sm leading-relaxed">
        <h2 className="flex items-center gap-2 text-headline"><TrendingUp className="h-5 w-5 text-high" aria-hidden /> If a number is high</h2>
        <p>One high reading is <strong>information, not a failure</strong>. Food, stress, poor sleep,
          healing from surgery — lots of things nudge it up. Jot a note about what was going on
          and move on with your day.</p>
        <p>What matters is the pattern over weeks, and the app watches that for you. If highs keep
          landing at the same time of day, it'll say so — and that's a genuinely useful thing to
          bring to your doctor.</p>
      </CardBody></Card>

      <Card><CardBody className="space-y-2.5 text-sm leading-relaxed">
        <h2 className="flex items-center gap-2 text-headline"><Droplet className="h-5 w-5 text-accent" aria-hidden /> Words you'll hear</h2>
        <p><strong>Mealtime insulin</strong> (yours is NovoRapid) — fast-acting, taken with food.<br />
          <strong>Background insulin</strong> (yours is Lantus) — slow and steady, once at bedtime.<br />
          <strong>Ozempic</strong> — a once-a-week injection that helps your body use its own insulin better.<br />
          <strong>Your zone</strong> — the glucose range you and your doctor aim for. In this app it's the teal band on every chart.<br />
          <strong>HbA1c</strong> — a blood test showing your average over ~3 months. The one number doctors care about most; yours has been heading the right way.</p>
      </CardBody></Card>

      <Card className="ring-1 ring-inrange/25"><CardBody className="space-y-2 text-sm leading-relaxed">
        <h2 className="flex items-center gap-2 text-headline"><HeartHandshake className="h-5 w-5 text-inrange" aria-hidden /> The honest part</h2>
        <p>Some days you'll log everything; some days you'll log one reading at 11 pm. Both count.
          You're recovering from surgery <em>and</em> learning a new skill at the same time — that's
          two hard things at once, and doing it imperfectly is still doing it.</p>
      </CardBody></Card>

      <Link href="/profile" className="block">
        <Card className="transition-transform active:scale-[0.99]">
          <CardBody className="flex items-center gap-3">
            <LifeBuoy className="h-5 w-5 text-low" aria-hidden />
            <span className="flex-1 text-sm font-medium">Emergency card — who to call, what helpers should know</span>
          </CardBody>
        </Card>
      </Link>
    </div>
  );
}

"use client";
/**
 * Appointments & checks — the periodic-care picture: visits, labs, eyes,
 * feet, scripts, vaccinations. Due-ness uses the usual Australian cadences
 * (HbA1c ~3-6 months, eyes ~2 years, feet ~yearly) phrased as "worth
 * booking" — cadence is ultimately the care team's call, and it says so.
 */
import { PageHeader } from "@/components/app/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { inventoryHealth } from "@/lib/inventory";
import { cn } from "@/lib/cn";
import { useDB } from "@/lib/store";
import { CalendarClock, Eye, FlaskConical, Footprints, Pill, Syringe } from "lucide-react";
import Link from "next/link";

const DAY = 86400000;
const monthsAgo = (iso: string) => Math.floor((Date.now() - new Date(iso).getTime()) / (30 * DAY));

export default function AppointmentSafety() {
  const db = useDB();
  const upcoming = db.appts.filter(a => new Date(a.at) > new Date()).sort((a, b) => a.at.localeCompare(b.at));
  const { nextRefill } = inventoryHealth(db);
  const sc = db.screenings;

  const checks = [
    { icon: FlaskConical, label: "HbA1c blood test", last: sc.hba1cAt, dueMonths: 3,
      note: "usually every 3–6 months" },
    { icon: Eye, label: "Eye check", last: sc.eyeCheckAt, dueMonths: 24, note: "usually every 1–2 years" },
    { icon: Footprints, label: "Foot check", last: sc.footCheckAt, dueMonths: 12, note: "usually yearly" }
  ].map(c => ({ ...c, ago: monthsAgo(c.last), due: monthsAgo(c.last) >= c.dueMonths }));

  return (
    <div className="space-y-5">
      <PageHeader title="Appointments & checks" sub="The periodic-care picture — cadence is your team's call; this just keeps track" />

      <section>
        <h2 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wider text-mute">Upcoming</h2>
        {upcoming.length === 0
          ? <p className="px-1 text-sm text-mute">Nothing booked. If any check below reads "worth booking", that&apos;s the nudge.</p>
          : <Card>{upcoming.slice(0, 5).map((a, i) => (
              <CardBody key={a.id} className={cn("flex items-center gap-3", i > 0 && "hairline-t")}>
                <CalendarClock className="h-5 w-5 shrink-0 text-accent" aria-hidden />
                <div className="flex-1 text-sm">
                  <span className="font-medium">{a.purpose}</span>
                  <span className="block text-xs text-mute">{a.doctor}</span>
                </div>
                <time className="text-xs text-mute">{new Date(a.at).toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short" })}</time>
              </CardBody>
            ))}</Card>}
      </section>

      <section>
        <h2 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wider text-mute">Routine checks</h2>
        <Card>
          {checks.map((c, i) => (
            <CardBody key={c.label} className={cn("flex items-center gap-3", i > 0 && "hairline-t")}>
              <c.icon className={cn("h-5 w-5 shrink-0", c.due ? "text-high" : "text-accent")} aria-hidden />
              <div className="flex-1 text-sm">
                <span className="font-medium">{c.label}</span>
                <span className="block text-xs text-mute">Last: {c.ago === 0 ? "this month" : `${c.ago} month${c.ago === 1 ? "" : "s"} ago`} · {c.note}</span>
              </div>
              <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold", c.due ? "bg-high/15 text-high" : "bg-inrange/15 text-inrange")}>
                {c.due ? "WORTH BOOKING" : "UP TO DATE"}
              </span>
            </CardBody>
          ))}
          <CardBody className="hairline-t flex items-center gap-3">
            <Pill className="h-5 w-5 shrink-0 text-accent" aria-hidden />
            <div className="flex-1 text-sm">
              <span className="font-medium">Prescription renewals</span>
              <span className="block text-xs text-mute">
                {nextRefill ? `${nextRefill.med.name} first — about ${nextRefill.stock.daysLeft} days of supply left` : "Nothing running low"}
              </span>
            </div>
            <Link href="/meds/inventory" className="text-xs font-semibold text-accent">Supply →</Link>
          </CardBody>
          <CardBody className="hairline-t flex items-center gap-3">
            <Syringe className="h-5 w-5 shrink-0 text-accent" aria-hidden />
            <div className="flex-1 text-sm">
              <span className="font-medium">Vaccinations</span>
              <span className="block text-xs text-mute">
                {db.safetyPlan.vaccinations || "Flu shots matter more with diabetes — note yours in the Safety Plan"}
              </span>
            </div>
            <Link href="/safety/plan" className="text-xs font-semibold text-accent">Edit →</Link>
          </CardBody>
        </Card>
      </section>
    </div>
  );
}

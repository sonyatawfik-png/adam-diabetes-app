"use client";
/**
 * Reports hub — ten documents, appointment-ready, all computed live.
 */
import { PageHeader } from "@/components/app/page-header";
import { Card, CardBody } from "@/components/ui/card";
import {
  Activity, CalendarRange, ChevronRight, Droplet, FileText, FlaskConical,
  HeartPulse, Pill, Scale, Stethoscope
} from "lucide-react";
import Link from "next/link";

const groups = [
  { title: "For your care team", items: [
    { slug: "gp", icon: Stethoscope, title: "GP Summary", desc: "The 15-minute-visit document — everything, one page." },
    { slug: "endocrinologist", icon: Droplet, title: "Endocrinologist Report", desc: "Glycaemic deep-dive: variability, patterns, hypo log." }
  ]},
  { title: "Periodic", items: [
    { slug: "weekly", icon: CalendarRange, title: "Weekly Report", desc: "The week that was, against the week before." },
    { slug: "monthly", icon: CalendarRange, title: "Monthly Report", desc: "Thirty days of glucose, weight and pressure." },
    { slug: "yearly", icon: CalendarRange, title: "Yearly Report", desc: "The long arc — HbA1c trajectory and screenings." }
  ]},
  { title: "By topic", items: [
    { slug: "medications", icon: Pill, title: "Medication Report", desc: "Schedules, insulin totals, logging record." },
    { slug: "weight", icon: Scale, title: "Weight Report", desc: "Trend, BMI, distance to target." },
    { slug: "bp", icon: HeartPulse, title: "Blood Pressure Report", desc: "Means, classification bands, direction." },
    { slug: "blood-tests", icon: FlaskConical, title: "Blood Test Report", desc: "Every lab result against its reference range." },
    { slug: "hba1c", icon: Activity, title: "HbA1c Report", desc: "Laboratory history vs current estimates." }
  ]}
];

export default function ReportsHub() {
  return (
    <div className="space-y-5">
      <PageHeader title="Reports" back={false} sub="Print, save as PDF, share or email — each one" />
      {groups.map(g => (
        <section key={g.title}>
          <h2 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wider text-mute">{g.title}</h2>
          <div className="space-y-3">
            {g.items.map(r => (
              <Link key={r.slug} href={`/reports/${r.slug}`} className="block">
                <Card className="transition-transform active:scale-[0.99]">
                  <CardBody className="flex items-center gap-4">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent/12 text-accent">
                      <r.icon className="h-5 w-5" />
                    </span>
                    <div className="flex-1">
                      <div className="text-headline">{r.title}</div>
                      <div className="text-xs text-mute">{r.desc}</div>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-mute" aria-hidden />
                  </CardBody>
                </Card>
              </Link>
            ))}
          </div>
        </section>
      ))}
      <p className="px-1 text-xs text-mute">
        <FileText className="mr-1 inline h-3.5 w-3.5" aria-hidden />
        Generated live from your log the moment you open them. They speak fluent doctor — you never need to study them yourself.
      </p>
    </div>
  );
}

"use client";
import { PageHeader } from "@/components/app/page-header";
import { Card } from "@/components/ui/card";
import { Activity, BookOpen, LifeBuoy, Sparkle, CalendarDays, Download, HeartHandshake, FileText, GlassWater, HeartPulse, MessageSquareHeart, Pill, Scale, Settings, Sparkles, Syringe, Trophy, User, UtensilsCrossed, ChevronRight, Bell } from "lucide-react";
import Link from "next/link";

const groups = [
  { title: "Trackers", items: [
    { href: "/injections", label: "Injection Tracker", icon: Syringe },
    { href: "/weight", label: "Weight", icon: Scale },
    { href: "/bp", label: "Blood Pressure", icon: HeartPulse },
    { href: "/exercise", label: "Exercise", icon: Activity },
    { href: "/meals", label: "Meals", icon: UtensilsCrossed },
    { href: "/water", label: "Water", icon: GlassWater }
  ]},
  { title: "Manage", items: [
    { href: "/safety", label: "Safety Centre", icon: LifeBuoy },
    { href: "/assistant", label: "Assistant", icon: Sparkle },
    { href: "/import", label: "Import readings", icon: Download },
    { href: "/health", label: "Health connections", icon: HeartPulse },
    { href: "/family", label: "Family sharing", icon: HeartHandshake },
    { href: "/guide", label: "How this works", icon: BookOpen },
    { href: "/insights", label: "Insights", icon: Sparkles },
    { href: "/achievements", label: "Achievements", icon: Trophy },
    { href: "/meds", label: "Medications", icon: Pill },
    { href: "/calendar", label: "Calendar", icon: CalendarDays },
    { href: "/reports", label: "Reports", icon: FileText },
    { href: "/notifications", label: "Notifications", icon: Bell },
    { href: "/profile", label: "Profile & Emergency", icon: User },
    { href: "/feedback", label: "Feedback", icon: MessageSquareHeart },
    { href: "/settings", label: "Settings", icon: Settings }
  ]}
];

export default function MoreScreen() {
  return (
    <div className="space-y-5">
      <PageHeader title="More" back={false} />
      {groups.map(g => (
        <section key={g.title}>
          <h2 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wider text-mute">{g.title}</h2>
          <Card>
            {g.items.map((it, i) => (
              <Link key={it.href} href={it.href}
                className={`flex min-h-[52px] items-center gap-3 px-5 py-3 transition-colors hover:bg-overlay ${i > 0 ? "hairline-t" : ""}`}>
                <it.icon className="h-5 w-5 text-accent" aria-hidden />
                <span className="flex-1 text-sm font-medium">{it.label}</span>
                <ChevronRight className="h-4 w-4 text-mute" aria-hidden />
              </Link>
            ))}
          </Card>
        </section>
      ))}
    </div>
  );
}

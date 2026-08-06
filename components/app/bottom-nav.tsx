"use client";
import { cn } from "@/lib/cn";
import { Home, CalendarClock, BarChart3, LayoutGrid, Plus, Droplet, UtensilsCrossed, Syringe, Scale, HeartPulse, Activity } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Sheet } from "@/components/ui/sheet";
import { nextSlot, useDB } from "@/lib/store";
import { tap } from "@/lib/haptics";

const tabs = [
  { href: "/", label: "Home", icon: Home },
  { href: "/day", label: "Day", icon: CalendarClock },
  { href: "/graphs", label: "Data", icon: BarChart3 },
  { href: "/more", label: "More", icon: LayoutGrid }
];

export function BottomNav() {
  const path = usePathname();
  const router = useRouter();
  const db = useDB();
  const [open, setOpen] = useState(false);
  const slot = nextSlot(db);

  const quick = [
    ...(slot ? [{ label: `${slot[0].toUpperCase()}${slot.slice(1)} check`, icon: Droplet, href: `/check/${slot}`, hot: true }] : []),
    { label: "Glucose", icon: Droplet, href: "/check/spot" },
    { label: "Meal", icon: UtensilsCrossed, href: "/meals" },
    { label: "Insulin", icon: Syringe, href: "/injections" },
    { label: "Water", icon: Droplet, href: "/water" },
    { label: "Weight", icon: Scale, href: "/weight" },
    { label: "Blood pressure", icon: HeartPulse, href: "/bp" },
    { label: "Exercise", icon: Activity, href: "/exercise" }
  ];

  return (
    <>
      <nav aria-label="Primary" className="print:hidden glass hairline-t fixed inset-x-0 bottom-0 z-40 pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto grid h-16 max-w-lg grid-cols-5 items-center px-2">
          {tabs.slice(0, 2).map(t => <Tab key={t.href} {...t} active={path === t.href} />)}
          <div className="relative flex justify-center">
            <button onClick={() => { tap(); setOpen(true); }} aria-label="Log something"
              className="absolute -top-7 flex h-14 w-14 items-center justify-center rounded-full bg-accent text-[#0E1116] shadow-fab transition-transform active:scale-95">
              <Plus className="h-7 w-7" strokeWidth={2.5} />
            </button>
          </div>
          {tabs.slice(2).map(t => <Tab key={t.href} {...t} active={path.startsWith(t.href)} />)}
        </div>
      </nav>

      <Sheet open={open} onClose={() => setOpen(false)} title="Log something">
        <div className="grid grid-cols-4 gap-3">
          {quick.map(q => (
            <button key={q.label} onClick={() => { setOpen(false); router.push(q.href); }}
              className={cn("flex min-h-[84px] flex-col items-center justify-center gap-2 rounded-2xl p-3 text-center transition-all active:scale-95",
                q.hot ? "col-span-4 flex-row bg-accent/15 ring-1 ring-accent/40 text-accent font-semibold" : "bg-raised ring-1 ring-hairline/10 hover:bg-overlay")}>
              <q.icon className="h-6 w-6" aria-hidden />
              <span className="text-xs font-medium leading-tight">{q.label}</span>
            </button>
          ))}
        </div>
      </Sheet>
    </>
  );
}
function Tab({ href, label, icon: Icon, active }: { href: string; label: string; icon: any; active: boolean }) {
  return (
    <Link href={href} aria-current={active ? "page" : undefined}
      className={cn("flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] font-medium transition-colors",
        active ? "text-accent" : "text-mute hover:text-ink")}>
      <Icon className="h-[22px] w-[22px]" strokeWidth={active ? 2.4 : 2} aria-hidden />
      {label}
    </Link>
  );
}

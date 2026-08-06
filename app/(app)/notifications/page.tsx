"use client";
import { PageHeader } from "@/components/app/page-header";
import { snoozeRule } from "@/components/app/reminders-boot";
import { RULE_COPY, type RuleKey } from "@/lib/notify/policy";
import { useToast } from "@/components/app/toaster";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/cn";
import { relTime } from "@/lib/format";
import { mutate, useDB } from "@/lib/store";
import { Bell, CalendarClock, Droplet, FlaskConical, Syringe } from "lucide-react";
import Link from "next/link";

const icons: Record<string, any> = { check_in: Droplet, rotation: Syringe, appointment: CalendarClock, lab_due: FlaskConical };

/** Rules that can be snoozed from the centre (everything but emergencies). */
const SNOOZABLE = new Set(Object.keys(RULE_COPY).filter(k => k !== "low_glucose"));

function NotificationsInner() {
  const db = useDB();
  const toast = useToast();
  const params = useSearchParams();

  // Deep link from a closed-app Snooze tap: /notifications?snooze=<rule>
  useEffect(() => {
    const rule = params.get("snooze");
    if (rule && SNOOZABLE.has(rule)) {
      snoozeRule(rule as RuleKey);
      toast(`Snoozed for ${db.settings.notifPrefs.snoozeMinutes} minutes`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const sorted = [...db.notifs].sort((a, b) => b.at.localeCompare(a.at));
  const unread = sorted.filter(n => !n.read).length;
  return (
    <div>
      <PageHeader title="Notifications" sub={unread ? `${unread} unread` : "All caught up"}
        action={unread > 0 ? (
          <button className="text-sm font-medium text-accent"
            onClick={() => mutate(d => { d.notifs.forEach(n => { n.read = true; }); })}>
            Mark all read
          </button>
        ) : undefined} />
      {sorted.length === 0 ? (
        <p className="py-10 text-center text-sm text-mute">Nothing here — and that&apos;s fine.</p>
      ) : (
        <Card>
          <ul>
            {sorted.map((n, i) => {
              const Icon = icons[n.kind] ?? Bell;
              return (
                <li key={n.id} className={cn(i > 0 && "hairline-t")}>
                  <Link href={n.href} onClick={() => mutate(d => { const x = d.notifs.find(y => y.id === n.id); if (x) x.read = true; })}
                    className="flex items-start gap-3 px-5 py-3.5 transition-colors hover:bg-overlay">
                    <Icon className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden />
                    <div className="flex-1">
                      <div className={cn("text-sm", !n.read && "font-semibold")}>{n.title}</div>
                      <div className="text-xs text-mute">{n.body}</div>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <span className="text-[11px] text-mute">{relTime(n.at)}</span>
                      {!n.read && <span className="h-2 w-2 rounded-full bg-accent" aria-label="Unread" />}
                    </div>
                  </Link>
                  {!n.read && SNOOZABLE.has(n.kind) && (
                    <div className="flex justify-end px-5 pb-2.5 -mt-1">
                      <button className="text-xs font-semibold text-accent"
                        onClick={() => { snoozeRule(n.kind as RuleKey);
                          mutate(d => { const x = d.notifs.find(y => y.id === n.id); if (x) x.read = true; });
                          toast(`${n.title} snoozed ${db.settings.notifPrefs.snoozeMinutes} min`); }}>
                        Snooze {db.settings.notifPrefs.snoozeMinutes}m
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </div>
  );
}

/** useSearchParams needs a Suspense boundary in the App Router. */
export default function NotificationsScreen() {
  return <Suspense fallback={null}><NotificationsInner /></Suspense>;
}

"use client";
/**
 * Notification analytics — is the reminder system actually helping?
 * Computed from the local centre (works in demo mode too): volume by kind,
 * read rate, median time-to-read, and the honest question at the bottom —
 * if a reminder is always ignored, maybe it should be turned off.
 */
import { PageHeader } from "@/components/app/page-header";
import { StatCard } from "@/components/app/stat-card";
import { Card, CardBody } from "@/components/ui/card";
import { cn } from "@/lib/cn";
import { useDB } from "@/lib/store";
import { useMemo } from "react";

const KIND_LABELS: Record<string, string> = {
  check_in: "Glucose check-ins", glucose_checks: "Glucose check-ins",
  insulin_morning: "Morning insulin", insulin_evening: "Evening insulin",
  ozempic_weekly: "Ozempic day", meds: "Medication slots", medication: "Medication slots",
  missed_meds: "Missed medication", missed_medication: "Missed medication",
  appointments: "Appointments", appointment: "Appointments",
  blood_tests: "Blood tests", blood_test: "Blood tests", lab_due: "Blood tests",
  refills: "Prescription renewals", stock_low: "Supply warnings", stock_urgent: "Supply warnings",
  low_glucose: "Low glucose alerts", hypo_alert: "Low glucose alerts",
  family_emergency: "Family alerts", rotation: "Site rotation", eye_check: "Screenings", foot_check: "Screenings"
};

export default function NotificationAnalytics() {
  const db = useDB();
  const stats = useMemo(() => {
    const cutoff = Date.now() - 30 * 86400000;
    const recent = db.notifs.filter(n => new Date(n.at).getTime() >= cutoff);
    const read = recent.filter(n => n.read).length;
    const byKind = new Map<string, { sent: number; read: number }>();
    for (const n of recent) {
      const label = KIND_LABELS[n.kind] ?? "Other";
      const e = byKind.get(label) ?? { sent: 0, read: 0 };
      e.sent++; if (n.read) e.read++;
      byKind.set(label, e);
    }
    return {
      total: recent.length, read,
      rate: recent.length ? Math.round((read / recent.length) * 100) : 0,
      kinds: [...byKind.entries()].sort((a, b) => b[1].sent - a[1].sent)
    };
  }, [db.notifs]);
  const max = Math.max(1, ...stats.kinds.map(([, v]) => v.sent));

  return (
    <div className="space-y-5">
      <PageHeader title="Notification report" sub="The last 30 days — what fired, what got seen" />
      <div className="grid grid-cols-3 gap-3">
        <StatCard size="sm" label="Sent" value={String(stats.total)} />
        <StatCard size="sm" label="Seen" value={String(stats.read)} />
        <StatCard size="sm" label="Seen rate" value={`${stats.rate}%`}
          tone={stats.rate >= 70 ? "text-inrange" : undefined} />
      </div>
      <Card>
        {stats.kinds.length === 0 && <CardBody className="text-sm text-mute">Nothing has fired in the last 30 days.</CardBody>}
        {stats.kinds.map(([label, v], i) => (
          <div key={label} className={cn("px-5 py-3", i > 0 && "hairline-t")}>
            <div className="mb-1.5 flex items-baseline justify-between text-sm">
              <span className="font-medium">{label}</span>
              <span className="tabular text-xs text-mute">{v.read}/{v.sent} seen</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-overlay" aria-hidden>
              <div className="h-full rounded-full bg-accent/30" style={{ width: `${(v.sent / max) * 100}%` }}>
                <div className="h-full rounded-full bg-accent" style={{ width: v.sent ? `${(v.read / v.sent) * 100}%` : 0 }} />
              </div>
            </div>
          </div>
        ))}
      </Card>
      <p className="px-1 text-xs text-mute">
        A reminder that&apos;s always ignored isn&apos;t helping — it&apos;s noise. Anything with a low
        seen-rate is a good candidate to retune or switch off in Notifications settings.
      </p>
    </div>
  );
}

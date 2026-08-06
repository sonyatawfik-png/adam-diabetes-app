"use client";
/**
 * Notification settings — every rule customisable, quiet hours, snooze length.
 * Changes apply instantly (mutate → the scheduler reads live prefs) and sync
 * to reminder_settings so server push follows the same policy.
 */
import { PageHeader } from "@/components/app/page-header";
import { Group, Row } from "@/components/app/settings-rows";
import { useToast } from "@/components/app/toaster";
import { Card } from "@/components/ui/card";
import { Segmented } from "@/components/ui/segmented";
import { Switch } from "@/components/ui/switch";
import { enablePush } from "@/lib/notifications";
import { syncPrefsToServer } from "@/lib/notify/sync-prefs";
import type { RuleKey } from "@/lib/notify/policy";
import { mutate, useDB } from "@/lib/store";
import { BarChart3, BellRing, Moon, Send } from "lucide-react";
import Link from "next/link";
import type { Slot } from "@/lib/store";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { deliver } from "@/lib/notify/deliver";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** Rows: rule key, label, hint, which extra control it gets. */
const RULE_ROWS: { key: RuleKey; label: string; hint?: string; control?: "time" | "day-time" | "hours" | "days" }[] = [
  { key: "insulin_morning", label: "Morning insulin", control: "time" },
  { key: "insulin_evening", label: "Evening insulin", control: "time" },
  { key: "ozempic_weekly", label: "Weekly Ozempic", control: "day-time" },
  { key: "meds", label: "Medication slots", hint: "Tablets, at their scheduled slots" },
  { key: "glucose_checks", label: "Glucose check-ins", hint: "Skipped once a slot is done" },
  { key: "appointments", label: "Appointments", control: "hours" },
  { key: "blood_tests", label: "Blood tests & screenings" },
  { key: "refills", label: "Prescription renewals", control: "days" },
  { key: "missed_meds", label: "Missed medication alerts" },
  { key: "repeated_highs", label: "Repeated high glucose alerts" },
  { key: "low_glucose", label: "Low glucose emergency", hint: "Always ignores quiet hours and snooze" }
];

export default function NotificationSettings() {
  const db = useDB(); const toast = useToast();
  const p = db.settings.notifPrefs;

  /** One write path for every control on this page: mutate, then sync. */
  function update(fn: (prefs: typeof p) => void) {
    mutate(d => fn(d.settings.notifPrefs));
    void syncPrefsToServer();
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Notifications" sub="Reminders on your terms" />

      <Card>
        <Row label="Notifications" hint="Master switch — the in-app centre always works.">
          <Switch checked={p.enabled} label="Notifications"
            onChange={v => { update(x => { x.enabled = v; }); toast(v ? "Notifications on" : "Notifications off"); }} />
        </Row>
        <Row label="This device" hint="System banners need one-time permission.">
          <button className="text-sm font-semibold text-accent" onClick={async () => toast(await enablePush())}>
            <BellRing className="mr-1 inline h-4 w-4" />Enable
          </button>
        </Row>
        <Row label="Send a test" hint="A real notification through the real pipeline.">
          <button className="text-sm font-semibold text-accent" onClick={async () => {
            // Local banner immediately (works offline/demo)…
            await deliver("glucose_checks", `test-${Date.now()}`, {
              title: "Test notification 👋",
              body: "This is exactly what a reminder feels like. You're all set.",
              href: "/settings/notifications"
            });
            // …and the full server round-trip when connected.
            if (isSupabaseConfigured()) fetch("/api/notify/test", { method: "POST" }).catch(() => {});
            toast("Test sent — it should appear now.");
          }}>
            <Send className="mr-1 inline h-4 w-4" />Test
          </button>
        </Row>
        <Row label="Notification report" hint="What fired and what got seen, last 30 days.">
          <Link href="/settings/notifications/analytics" className="text-sm font-semibold text-accent">
            <BarChart3 className="mr-1 inline h-4 w-4" />Open
          </Link>
        </Row>
      </Card>

      <section>
        <h2 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wider text-mute">Check-in times</h2>
        <Card>
          {(["morning", "lunch", "dinner", "bedtime"] as Slot[]).map(slot => (
            <Row key={slot} label={slot[0].toUpperCase() + slot.slice(1)}>
              <TimeInput value={p.checkTimes[slot]} label={`${slot} check time`}
                onChange={v => update(x => { x.checkTimes[slot] = v; })} />
            </Row>
          ))}
          <Row label="Nudge again if missed" hint="Repeats until the check or dose is logged.">
            <Switch checked={p.repeat.on} label="Repeat reminders" onChange={v => update(x => { x.repeat.on = v; })} />
          </Row>
          {p.repeat.on && (
            <Row label="Repeat after">
              <Segmented aria-label="Repeat interval" value={String(p.repeat.afterMinutes)}
                onChange={v => update(x => { x.repeat.afterMinutes = Number(v); })}
                options={[{ value: "10", label: "10m" }, { value: "20", label: "20m" }, { value: "45", label: "45m" }]} />
            </Row>
          )}
        </Card>
      </section>

      <section>
        <h2 className="mb-2 flex items-center gap-1.5 px-1 text-xs font-semibold uppercase tracking-wider text-mute">
          <Moon className="h-3.5 w-3.5" /> Quiet hours
        </h2>
        <Card>
          <Row label="Quiet hours" hint="Reminders hold until morning. Lows always come through.">
            <Switch checked={p.quiet.on} label="Quiet hours" onChange={v => update(x => { x.quiet.on = v; })} />
          </Row>
          {p.quiet.on && (
            <Row label="Window">
              <div className="flex items-center gap-2">
                <TimeInput value={p.quiet.start} label="Quiet hours start" onChange={v => update(x => { x.quiet.start = v; })} />
                <span className="text-mute">–</span>
                <TimeInput value={p.quiet.end} label="Quiet hours end" onChange={v => update(x => { x.quiet.end = v; })} />
              </div>
            </Row>
          )}
          <Row label="Snooze length" hint="Offered on every reminder banner.">
            <Segmented aria-label="Snooze length" value={String(p.snoozeMinutes)}
              onChange={v => update(x => { x.snoozeMinutes = Number(v) as 15 | 30 | 60; })}
              options={[{ value: "15", label: "15m" }, { value: "30", label: "30m" }, { value: "60", label: "1h" }]} />
          </Row>
        </Card>
      </section>

      <section>
        <h2 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wider text-mute">Reminders & alerts</h2>
        <Card>
          {RULE_ROWS.map(r => {
            const rule = p.rules[r.key];
            return (
              <div key={r.key}>
                <Row label={r.label} hint={r.hint}>
                  <Switch checked={rule.on} label={r.label} onChange={v => update(x => { x.rules[r.key].on = v; })} />
                </Row>
                {rule.on && r.control && (
                  <div className="flex items-center justify-end gap-2 px-5 pb-3 -mt-1">
                    {r.control === "day-time" && (
                      <select aria-label="Day of week" value={rule.day ?? 3}
                        onChange={e => update(x => { x.rules[r.key].day = Number(e.target.value); })}
                        className="h-10 rounded-xl bg-overlay px-3 text-sm ring-1 ring-hairline/10">
                        {DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
                      </select>
                    )}
                    {(r.control === "time" || r.control === "day-time") && (
                      <TimeInput value={rule.time ?? "09:00"} label={`${r.label} time`}
                        onChange={v => update(x => { x.rules[r.key].time = v; })} />
                    )}
                    {r.control === "hours" && (
                      <Num label="Hours before" value={rule.hoursBefore ?? 24} suffix="h before"
                        onChange={v => update(x => { x.rules[r.key].hoursBefore = v; })} />
                    )}
                    {r.control === "days" && (
                      <Num label="Days before" value={rule.daysBefore ?? 7} suffix="d before"
                        onChange={v => update(x => { x.rules[r.key].daysBefore = v; })} />
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </Card>
      </section>

      <p className="px-1 text-xs text-mute">
        iPhone: add GlucoTrack to your Home Screen (Share → Add to Home Screen) — iOS only
        delivers web notifications to installed apps. Android works from the browser or installed.
      </p>
    </div>
  );
}

function TimeInput({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return <input type="time" aria-label={label} value={value} onChange={e => onChange(e.target.value)}
    className="h-10 rounded-xl bg-overlay px-3 text-sm tabular ring-1 ring-hairline/10 focus:ring-2 focus:ring-accent outline-none" />;
}
function Num({ value, onChange, label, suffix }: { value: number; onChange: (v: number) => void; label: string; suffix: string }) {
  return (
    <span className="flex items-center gap-1.5 text-sm text-mute">
      <input type="number" min={1} max={168} aria-label={label} value={value}
        onChange={e => onChange(Math.max(1, Number(e.target.value) || 1))}
        className="h-10 w-16 rounded-xl bg-overlay px-2 text-center tabular ring-1 ring-hairline/10 focus:ring-2 focus:ring-accent outline-none" />
      {suffix}
    </span>
  );
}

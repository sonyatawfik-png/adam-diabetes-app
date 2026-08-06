"use client";
import { PageHeader } from "@/components/app/page-header";
import { Group, Row } from "@/components/app/settings-rows";
import { useTheme } from "@/components/app/theme-provider";
import { useToast } from "@/components/app/toaster";
import { Card } from "@/components/ui/card";
import { Segmented } from "@/components/ui/segmented";
import { Switch as SwitchInline } from "@/components/ui/switch";
import { mutate, resetDemo, useDB } from "@/lib/store";
import { toDisplay, unitLabel } from "@/lib/medical";
import { APP_VERSION, BUILD_DATE } from "@/lib/version";
import { enablePush } from "@/lib/notifications";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";

export default function SettingsScreen() {
  const db = useDB(); const toast = useToast();
  const { theme, setTheme } = useTheme();
  const router = useRouter();
  const s = db.settings;
  const configured = isSupabaseConfigured();

  /** Ask the browser + server to enable push reminders; toast the outcome. */
  async function onEnablePush() { toast(await enablePush()); }

  /**
   * End the session AND clear this device's local copy. Local-first means
   * the health record lives in localStorage — leaving it behind on sign-out
   * would expose it on shared devices and, worse, merge into whichever
   * account signs in next. Everything synced is safe in the account and
   * returns on next sign-in.
   */
  async function onSignOut() {
    const sb = getSupabase();
    if (sb) await sb.auth.signOut();
    localStorage.clear();
    router.push("/login"); router.refresh();
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Settings" back={false} />

      <Group title="Units & targets">
        <Row label="Glucose unit" hint="Display only — your data is safe.">
          <Segmented aria-label="Glucose unit" value={s.unit}
            onChange={v => { mutate(d => { d.settings.unit = v; }); toast(`Units changed to ${unitLabel(v)}`); }}
            options={[{ value: "mmol", label: "mmol/L" }, { value: "mgdl", label: "mg/dL" }]} />
        </Row>
        <Row label="Target range" hint={`Your zone: ${toDisplay(s.targetLow, s.unit)} – ${toDisplay(s.targetHigh, s.unit)} ${unitLabel(s.unit)} — set with your care team`}>
          <span className="tabular text-sm font-semibold text-accent">{toDisplay(s.targetLow, s.unit)}–{toDisplay(s.targetHigh, s.unit)}</span>
        </Row>
      </Group>

      <Group title="Appearance">
        <Row label="Theme">
          <Segmented aria-label="Theme" value={theme} onChange={t => { setTheme(t); toast(`Theme: ${t}`); }}
            options={[{ value: "system", label: "System" }, { value: "dark", label: "Dark" }, { value: "light", label: "Light" }]} />
        </Row>
      </Group>

      <Group title="Goals">
        <Row label="Daily water" hint="Used by the Water screen">
          <span className="tabular text-sm font-semibold">{s.waterGoalMl.toLocaleString()} ml</span>
        </Row>
        <Row label="Weekly exercise">
          <span className="tabular text-sm font-semibold">{s.exerciseGoalMin} min</span>
        </Row>
        <Row label="Target weight">
          <span className="tabular text-sm font-semibold">{s.weightTargetKg} kg</span>
        </Row>
      </Group>

      <Group title="Accessibility">
        <Row label="Large text" hint="Scales the whole interface.">
          <SwitchInline checked={s.a11y.largeText}
            onChange={(v) => { mutate(d => { d.settings.a11y.largeText = v; }); toast(v ? "Large text on" : "Large text off"); }} label="Large text" />
        </Row>
        <Row label="Assistant on dashboard" hint="One computed observation about your data, updated live.">
          <SwitchInline checked={s.assistantOnDashboard !== false} label="Assistant on dashboard"
            onChange={v => mutate(d => { d.settings.assistantOnDashboard = v; })} />
        </Row>
        <Row label="High contrast" hint="Pure black, hard borders, brighter text — for bright sun or low vision.">
          <SwitchInline checked={Boolean(s.a11y.highContrast)} label="High contrast"
            onChange={v => mutate(d => { d.settings.a11y.highContrast = v; })} />
        </Row>
        <Row label="Colour-blind friendly" hint="Colours picked to stay distinct; charts use shapes too.">
          <SwitchInline checked={s.a11y.colorBlind}
            onChange={(v) => { mutate(d => { d.settings.a11y.colorBlind = v; }); toast(v ? "Colour-blind palette on" : "Standard palette"); }} label="Colour-blind friendly" />
        </Row>
      </Group>

      <Group title="Notifications">
        <Row label="Reminders & alerts" hint="Times, quiet hours, snooze — all customisable.">
          <a href="/settings/notifications" className="text-sm font-semibold text-accent">Customise</a>
        </Row>
      </Group>

      {configured && (
        <Group title="Account & sync">
          <Row label="Push reminders" hint="Check-in nudges on this device.">
            <button className="text-sm font-semibold text-accent" onClick={onEnablePush}>Enable</button>
          </Row>
          <Row label="Download my data" hint="Everything, as one JSON file.">
            <a className="text-sm font-semibold text-accent" href="/api/export">Export</a>
          </Row>
          <Row label="Sign out" hint="Ends the session and clears this device — everything synced is safe in your account.">
            <button className="text-sm font-semibold text-low" onClick={onSignOut}>Sign out</button>
          </Row>
        </Group>
      )}

      <Group title="Data & privacy">
        <Row label="Privacy & your data" hint="Where data lives, export, erase.">
          <a href="/settings/privacy" className="text-sm font-semibold text-accent">Open</a>
        </Row>
        <Row label="Reset demo data" hint="Restores the seeded 14-day history.">
          <button className="text-sm font-semibold text-low" onClick={() => { resetDemo(); toast("Demo data reset"); }}>Reset</button>
        </Row>
      </Group>

      <Group title="About">
        <Row label="Version" hint={`Built ${BUILD_DATE}`}>
          <span className="tabular text-sm font-semibold">{APP_VERSION}</span>
        </Row>
        <Row label="Achievements" hint="Streaks and milestones from your log.">
          <a href="/achievements" className="text-sm font-semibold text-accent">View</a>
        </Row>
        <Row label="Send feedback" hint="Bugs, ideas, praise — all welcome.">
          <a href="/feedback" className="text-sm font-semibold text-accent">Write</a>
        </Row>
      </Group>

      <p className="px-1 text-xs text-mute">
        GlucoTrack Pro v1.0 · Personal tracking software — not a medical device.
        Targets and dosing decisions belong to you and your care team.
      </p>
    </div>
  );
}

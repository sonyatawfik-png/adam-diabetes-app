# GlucoTrack Pro

Built for Adam — recovering from surgery, new to insulin and Ozempic. Every
screen speaks plain language ("mealtime insulin", "your zone"), medical
vocabulary lives only in the doctor-facing reports, the low-glucose path puts
the person before the log, and a one-minute guide (More → How this works) is
there for overwhelmed days. v1.5.0.

Personal diabetes tracking PWA. Next.js 14 · React 18 · TypeScript (strict) · TailwindCSS · Supabase · Recharts.

## Run it
```bash
npm install
npm run dev          # local demo mode — no account, seeded data, everything works
```

### Connect the backend
```bash
cp .env.example .env.local        # fill in your Supabase project values
npx supabase db push              # applies migrations 0001–0003
npx supabase functions deploy send-reminders backup-export
```
Set edge-function secrets (SB_URL, SB_SERVICE_ROLE_KEY, VAPID_*) in the dashboard,
store `project_url` + `service_role_key` in Vault, and enable pg_cron + pg_net.
With env vars present the login screen switches to real auth and sync turns on.

## Architecture
**Local-first.** The store (`lib/store.ts`) is the device's source of truth; the UI
never waits on the network. `mutate()` — the single write path — diffs synced
collections and queues changes in a persistent outbox.

**Sync** (`lib/sync/engine.ts`): push validates each row with zod
(`lib/validation/schemas.ts`, the twin of the DB CHECK constraints), maps it
(`lib/sync/mappers.ts`), and upserts under RLS; pull walks per-table
`updated_at` watermarks and merges with last-write-wins on `client_updated_at`
— enforced server-side too by the `trg_lww` trigger, so no device can regress data.

**Security**: RLS on every table (`user_id = auth.uid()`), JWT re-validation in
middleware and every API route, service-role key confined to edge functions,
private backup bucket readable only by the owner, audit triggers from 0001.

**Backups**: nightly per-user JSON snapshots to Storage (30-day retention) via
`backup-export`, on-demand via `GET /api/export`, plus Supabase PITR underneath.

**Notifications**: `send-reminders` runs every 15 min, computes each user's
check-in windows in their own timezone, sends Web Push (dead subscriptions are
pruned), and mirrors every send into `notification_history` — the in-app
Notification Centre and the push stream never disagree.

## Intelligence
`lib/intelligence/` is the automatic layer:
- **metrics.ts** — pure functions, DB in / numbers out: weekly & monthly averages,
  estimated HbA1c (ADAG) + GMI, time in range, medication logging compliance,
  weight slope (least-squares, kg/week), BP trend, BMI, daily insulin totals,
  week-over-week deltas.
- **alerts.ts** — the rules engine: low glucose now, repeated lows, repeated highs
  by time-of-day, missed medication (grace-period aware), weekly Ozempic due/overdue,
  antibiotic course ending/complete, appointment ≤7 days, HbA1c / eye / foot
  screenings due — plus positive insights when the week's numbers improved.
- **use-insights.ts** — re-evaluates on every store change; `AlertsBoot` mirrors
  time-sensitive alerts into the Notification Centre idempotently (deterministic
  ids — one alert per rule per day, on every synced device).
Everything is computed, never stored, so the Dashboard, the Insights screen and
the alerts can never disagree. Alerts inform and point at data; they never dose.

## Polish (v1.4.0)
Route transitions (template.tsx rise-in), skeleton loading, haptic vocabulary
(`lib/haptics.ts`: tap on saves, success on goals, firm buzz on lows — Android;
silent no-op on iOS Safari), dependency-free canvas confetti on goal moments
(day complete, water goal, exercise goal, achievement unlock — respects
reduced-motion), ten achievements + daily streak (`lib/achievements.ts`,
computed like everything else, congratulated exactly once), large-text mode
(root font scaling) and a colour-blind-friendly Okabe–Ito palette (charts
already double-encode with shape), offline app shell in the service worker
(network-first navigations with cache fallback; /api/ never cached),
What's New sheet once per version (`lib/version.ts`), a feedback channel
(table + RLS in 0005, mailto fallback), and an honest privacy page with
export and one-confirm erase.

## Notifications
Two engines, one policy (`lib/notify/policy.ts`, mirrored in the edge function):
the client scheduler (`RemindersBoot`, minute tick) covers the app-open case
instantly; server push (`send-reminders`, every 15 min) covers app-closed.
Both write deterministic ids into the same centre — they can never double-fire.
Eleven rules: morning/evening insulin, weekly Ozempic (day + time pickers),
medication slots, glucose check-ins (skipped when the slot is done),
appointments (N hours before), blood tests, prescription renewals (N days
before), missed-medication, repeated-highs, and low-glucose emergency.
Everything is customisable at /settings/notifications; quiet hours hold all
reminders except lows (`requireInteraction` + vibration); snoozing works from
the banner's action button, the Notification Centre, and a ?snooze deep link
for closed-app taps. iOS 16.4+ requires Home Screen install for push; Android
works installed or in-browser — the manifest and SW cover both.

## Safety Centre (v3.0.0) + final review
Seven screens under /safety composed almost entirely from existing engines
(medication safety and appointment safety contain no new arithmetic — pure
views over inventory/schedule/screenings, so they can never disagree with
the rest of the app). New store object SafetyPlan (hospital, pharmacy,
support person, allergies, conditions, blood type, vaccinations, and the
user's own emergency instructions) edited with debounced autosave and
mirrored to safety_plans (migration 0011) where RLS grants read to family
holding emergency_alerts trust — the same trust that receives the alert may
read the plan. The emergency screen is deliberately theme-independent
(forced light/high-contrast for a paramedic in sunlight), 72px call targets
in thumb reach, verbatim patient instructions first, fully offline. Safety
alerts are three new calm pattern rules in the intelligence engine (≥3 lows
/week, ≥60% highs over 3 days, <50% insulin logging over 3 days) — each
pointing at plan review or the care team, never diagnosing. Final review in
the same pass: settings Row/Group deduplicated into components/app/
settings-rows.tsx, dashboard derived work memoized, genuine high-contrast
mode added (hc root class), dashboard imports consolidated, and the guides
cross-linked so every low-glucose surface reaches the emergency screen in
one tap.

## AI assistant (v2.2.0)
Architecture chosen for safety: the core is a DETERMINISTIC observation
engine (lib/assistant/observations.ts) — every sentence is a template around
arithmetic on the store (fasting week-over-week, insulin logging rate,
today's gaps, Ozempic due date, weight delta, appointments, supply). It
cannot diagnose or dose because its sentence space doesn't contain those
sentences; it works offline and in demo mode. Question chips map to
composer functions. The optional free-text layer (/api/assistant) activates
only when the deployer sets ANTHROPIC_API_KEY: data-minimised (client sends
computed aggregates, never raw readings), a hard system prompt (no
diagnosis, no dose talk, always hand dose questions to the care team), and
a post-hoc regex fence that replaces any dose-adjustment language with the
care-team hand-off. Dashboard shows the single top observation (toggle in
settings); the full conversation lives at /assistant.

## Platform health integration (v2.1.0)
The constraint stated first: HealthKit and Health Connect are native-only —
no web app can call them. Architecture: lib/health/ bridge abstraction with
two implementations. (1) File bridge, working today: Apple Health export.xml
parsed line-wise (no DOM; 200k-record ceiling; steps/calories aggregated per
day, HR kept as daily minimum, sleep summed from asleep intervals, BP halves
re-paired by timestamp; lb→kg). (2) Native bridge protocol documented in
bridge.ts (window.GlucoTrackHealth: requestPermissions/read/write/platform)
— a Capacitor or WebView wrapper implements it and the identical consent,
queue and conflict machinery drives real HealthKit / Health Connect.
Consent is per type, default OFF, enforced at PARSE time (unenabled types
are never even read from the file), with a master kill-switch. Engine laws:
outbound writes queue offline/bridgeless in healthQueue and flush via
flushOutbound(); incoming values colliding with user-recorded entries
(weight ±12h, BP ±30min) become healthConflicts resolved only by explicit
keep-mine / use-phone's / keep-both — no silent overwrites, structurally.
Samples (steps/HR/sleep/calories/walking) are a first-class synced
collection → health_samples (migration 0010, LWW + RLS).

## Meter integration (v2.0.0)
Provider/registry architecture in lib/meters/: adding a device = one adapter
file + one registry entry; nothing upstream changes. Manufacturer
independence is structural — the Bluetooth adapter speaks the Bluetooth SIG
standard Glucose Profile (service 0x1808, measurement 0x2A18 with IEEE-11073
SFLOAT parsing, RACP 0x2A52 "report all"), so any standards-compliant meter
works with no vendor SDK. Web Bluetooth is feature-detected and honestly
absent on iOS (the option stays visible with the reason; CSV/photo cover the
gap). CSV import auto-detects date/glucose columns and units (header words,
then content sniffing, mg/dL by magnitude) and shows its detection in the
review step. Photo import lazy-loads tesseract.js only on use; OCR is a
suggestion, never a save. All sources converge on one verification table —
editable values, clinical bounds, duplicates (±10 min, ±0.3 mmol) pre-flagged
and deselected. Provenance flows end to end: Reading.source/sourceLabel/
importBatchId → sync mappers → glucose_readings columns (migration 0009) +
glucose_import_batches ledger; the day timeline shows "from <device>" per
reading and /import/history shows the batch ledger. Manual entry is untouched
— the + button remains the primary path.

## Reports v2 (v1.9.0)
ReportShell gained a cover page (identity block, care team, the
patient-recorded-data disclaimer Australian clinicians need up front), an
auto-written executive summary per report, a persisted patient-notes block
printed beside ruled clinician-notes space, and PDF-friendly printing
(document.title becomes the filename; @page A4 14mm; break-inside guards).
Trend analysis compares the current fortnight against the previous
(glucoseStats gained an offset window); compliance is always labelled as
logging adherence, "reflects recording, not necessarily administration".
Two new documents: Hospital Summary (medication chart, recent doses, lows,
contacts) and a one-page Emergency Summary. HbA1c is dual-reported %/
mmol/mol as Australian labs do; dates en-AU. Care team + emergency contacts
were promoted from profile-page literals into Settings — one source shared
by the emergency card and every report. "Automatic recommendations" ship as
auto-generated discussion points by design: observations and questions,
never treatment advice.

## Notifications v2 (v1.8.0)
Transport truth, stated plainly: for this PWA, Web Push IS the production
transport — Apple relays it via APNs to installed PWAs (iOS 16.4+), Chrome
via FCM's web endpoint. A genuine FCM HTTP-v1 branch (service-account JWT
minted in the edge function) exists for future NATIVE apps: rows in
push_subscriptions carry transport='fcm' + a device token and flow through
the same pipeline. What made it production-grade: send-reminders v2 computes
everything app-closed server-side — custom check times, missed-medication
detection from synced doses, low-glucose detection from fresh readings with
family fan-out, weekly blood-test nudges, and escalation (criticals unopened
after 10 min are re-sent once). The delivery funnel is tracked end-to-end
(sent → delivered → opened via SW keepalive beacons to /api/notify/track),
feeding the analytics screen. Client-side: repeat-until-done nudges,
critical 5-minute repeats while a low stays unacknowledged, snoozes synced
to the server policy, and a test button that exercises the real pipeline.
iOS "Critical Alerts" that bypass the mute switch remain a native-app
entitlement — the closest web equivalent (requireInteraction + vibration +
repeats + escalation) is what ships here.

## Medication inventory (v1.7.0)
`lib/inventory.ts`, pure like the intelligence layer: stock = startQty −
usage since refill, where insulin usage is ACTUAL (summed from logged doses
by brand) and tablet/weekly usage is estimated from the schedule — the UI
labels which is which. `daysOfSupply()` is the single number shared by the
alerts engine (expired / urgent / low rules), refill reminders, and report
discussion points; the legacy static `refillDays` remains the fallback for
meds without inventory, so pre-existing behaviour is unchanged. Refills
append to per-med history and restart the computed clock. Migration 0007
adds server parity columns + `medication_refills` (RLS + family
view_medications policy). Screens: /meds/inventory dashboard, supply card on
home, stock chips on /meds, three new sections in the Medication Report.

## Family sharing (v1.6.0)
Members never touch the sync engine — Adam's devices stay local-first,
untouched. Family reads happen live under new share-aware RLS policies
(`has_share_permission(owner, perm)`, security definer) through
`/api/family/data`, with `lib/family/guard.ts` as explicit middleware on top
(two walls; a bug in one fails closed). All sharing state changes go through
security-definer RPCs (`family_invite/respond/update_permissions/revoke`)
that write `sharing_audit_log` in the same transaction — the log cannot be
skipped. `audit_logs` gained `actor_id` so family edits are attributed to the
person who made them. Emergency alerts: Adam's device POSTs
`/api/family/alert` on a low; the server fans out to members granted
`emergency_alerts` (in-app rows + Web Push), rate-limited per 30 minutes.
Invitation emails ride Supabase's account-invite for new addresses; existing
accounts see the invitation in-app.

## Reports
Ten professional documents from one engine (`app/(app)/reports/[type]`):
GP Summary, Endocrinologist, Weekly, Monthly, Yearly, Medication, Weight,
Blood Pressure, Blood Tests, HbA1c. Shared shell (`components/reports/`):
always-light paper, clinical header, print CSS (app chrome hidden), and an
action bar — Print / Save as PDF (system dialog), Share (native sheet with
clipboard fallback), Email (mailto with a computed digest). Data comes from
`lib/reports/data.ts`; "For discussion" sections are generated from the same
rules engine as the alerts and are framed as observations for the care team,
never prescriptions. Reports are computed live on open — nothing is stored.

## Surface map
| Layer | Where |
|---|---|
| Screens (21 routes) | `app/(app)/…`, `app/login` |
| UI primitives | `components/ui`, `components/app`, `components/charts` |
| Domain math | `lib/medical.ts` (units, GMI, TIR, bounds) |
| Intelligence | `lib/intelligence/` (metrics, rules, hook) |
| Store + outbox | `lib/store.ts` |
| Sync engine | `lib/sync/` |
| Validation | `lib/validation/schemas.ts` |
| Auth plumbing | `lib/supabase/`, `middleware.ts`, `app/auth/callback` |
| API routes | `app/api/health`, `app/api/export`, `app/api/summary` |
| Database | `supabase/migrations/0001–0003` |
| Edge functions | `supabase/functions/{send-reminders,backup-export}` |

Not a medical device: the software records and visualises; it never doses or diagnoses.

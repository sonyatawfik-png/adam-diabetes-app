# GlucoTrack Pro — Production Review

## v3.0.1 — PUBLIC RELEASE AUDIT (final)
Two release-blocking findings, both now fixed:

1. **The PWA was not installable.** No manifest.json existed and the layout
   never linked one — "Add to Home Screen" made a bookmark, iOS push was
   impossible, and the app-shortcuts feature didn't exist. Found by checking
   the files the service worker precaches instead of trusting the docs.
2. **Row Level Security was OFF on all 23 core tables.** Migration 0001
   documented the entire security model (sections 28–29) as comments and
   never emitted the statements; feature migrations secured only their own
   tables, so feature testing never noticed. Earlier reviews in this file
   claimed "RLS verified on every table" — **that claim was wrong**, and the
   correction is recorded here deliberately. Fixed by migration 0012
   (idempotent enablement + owner policies + trigger pairs + grant
   tightening + the circle-member patients-read policy), folded into
   setup/01 for new installs and shipped as setup/10 for existing ones.

Also found and fixed: migration 0010 referenced a function under the wrong
name (fresh deploys failed at that step); VAPID server variables were
undocumented for Vercel (family emergency push silently no-oped); ESLint
had never been configured — first real pass surfaced two stale-closure hook
bugs (day timeline, reminder scheduler) and one ARIA violation; an
assistant sentence with broken grammar ("a Dr Chen"), caught by the new
executable QA harness. Verified clean: every internal link against the
route tree (46 targets, 0 broken), env vars vs docs, error envelope
consistency, manifest validity, icons, dark/light/print themes, and 33
harness checks including the safety guarantee that no sentence the
assistant can produce contains dose advice.

**Post-release hotfix (3.0.2)**: setup/01 embedded the hardening migration,
whose patients share policy referenced care_circle_members — a table that
only exists after setup/04 — so script 1 failed on a clean project (reported
by the deployer; reproduced). Architectural fix: the policy's canonical home
moved into the family-sharing script (table guaranteed), and the hardening
script applies it conditionally via to_regclass, covering every ordering:
fresh 01→04, migrations 0001→0012, and 01→10 with family never installed.
Verification became EXECUTABLE: PostgreSQL 16 in-container with a Supabase
surface stub (auth schema, auth.uid/jwt, storage incl. foldername, three
roles); the full chain 01→04…09→10 plus the Adam seed with a real
auth.users row runs top-to-bottom with zero errors; re-running 01 produces
only already-exists duplicates (77/77 — the beginner banner's claim now
holds by measurement); RLS confirmed enabled on all 37 tables by pg_class.

**Verdict: production ready.** Build 61 routes / strict TS / zero lint;
harnesses 33/33; database model now matches its documentation.


## v3.0.0 final pass (Safety Centre release)
- **Duplication**: the seven-permission switch list existed twice (invite +
  member editor) and could drift; extracted to components/app/
  permission-switches.tsx. Earlier passes had already consolidated stat
  cards and report blocks — no other real duplication found.
- **Performance**: assistant screen computed the full observation set three
  times per render — memoised. Dashboard's observation/inventory work was
  already memoised. Bundle: heaviest route 223 kB first-load (reports, by
  recharts); OCR (tesseract) loads only on use. 58 routes, all green.
- **Accessibility**: high-contrast mode added alongside large-text and
  colour-blind modes; Safety Centre routes precached at SW install so the
  emergency screen and both guides work offline from the first launch —
  making the footer's offline promise literally true. Emergency screen is
  forced light/high-contrast with thumb-reach call targets and grouped
  aria labels (VoiceOver/TalkBack read it as one coherent card).
- **Security/privacy**: X-Robots-Tag noindex on every response (a health
  app is nobody's search result); camera permission scoped to self for
  photo import; safety_plans mirrors under owner RLS with the
  emergency_alerts share policy — family see the plan only if Adam granted
  exactly that.
- **Consistency**: every screen uses PageHeader + Card grammar; every
  guide ends at the care team; every "never" (no dosing, no diagnosis)
  re-verified across guides, alerts, assistant and reports.

# Earlier review (v1.4.1)

Six-lens review of the full codebase. Everything marked FIXED shipped in this build.

## 🏗 Architecture
- **Sound**: local-first store → single write path → outbox → validated sync under RLS,
  with server-side LWW guard. Intelligence/reports/notifications are pure layers over
  the same store — no second source of truth anywhere.
- **FIXED — side-effectful reads**: the sync engine read state via `applyRemote()`,
  persisting and notifying subscribers on every read (needless re-renders each sync
  tick). Added `getDB()`; reads are now pure.
- Accepted trade-off (documented): localStorage as the device cache instead of
  IndexedDB/Dexie. Personal-scale data fits comfortably; the store interface is the
  seam if migration is ever needed.

## ⚛️ React / Next.js
- **FIXED — hydration hazard**: `useSyncExternalStore` returned a *fresh* `seed()`
  object as the server snapshot on every call; React requires a cached snapshot and
  can loop otherwise. Now one frozen module-level snapshot.
- **FIXED — duplicate notifications**: AlertsBoot (id = insight id) and RemindersBoot
  (id = `esc-`+insight id) each wrote a centre entry for the same insight → doubles.
  Both paths now converge on the insight id; `deliver()` remains idempotent.
- **FIXED — dead code**: constant ternary in the check screen's post-save navigation.
- Verified: no `localStorage` in artifacts-style render paths; effects have cleanups;
  `useSearchParams` wrapped in Suspense; edge functions excluded from the TS program.

## 🔒 Security
- Verified: RLS on every table incl. new ones; JWT re-validated (`getUser`, not cookie
  trust) in middleware and every route; service-role key confined to server/edge; Vault
  for cron secrets; private backup bucket (owner-read, service-write); zod ↔ CHECK
  parity so no malformed row reaches Postgres; no dangerouslySetInnerHTML beyond the
  static theme boot script.
- **FIXED — headers**: added X-Frame-Options DENY, nosniff, Referrer-Policy,
  Permissions-Policy; `/api/*` → `Cache-Control: no-store`; `/sw.js` → no-cache so a
  stale worker can never pin an old version.
- **FIXED — RLS reality check**: anonymous feedback insert could never pass
  `user_id = auth.uid()`; signed-out users now route to the email fallback.
- Reviewed sw.js caching: navigations cache the static shell only (data renders
  client-side from the on-device store); `/api/` explicitly bypassed.

## ⚡ Performance
- Fixed the applyRemote read storm (above) — the biggest win.
- `mutate()` diffing is O(rows) JSON compare per write: fine at personal scale
  (~10² rows/collection); documented as the place to optimise if that changes.
- Route-level code splitting keeps first loads ≈ 90–216 kB; recharts is confined to
  chart routes; charts render without animation in print.

## ♿ Accessibility
- **FIXED — dialog focus**: Sheet now moves focus to the close control on open and
  restores it to the opener on close (Esc already worked).
- **FIXED — skip link**: keyboard users can jump past the chrome to `#main`.
- Existing and verified: visible focus rings, aria-live on dynamic values, reduced-
  motion kill-switch, chart data as tables, shape+colour double-encoding, large-text
  mode, Okabe–Ito colour-blind palette.

## 📱 Responsiveness / UX
- **FIXED**: KPI/achievement/insight grids widen on ≥ sm screens; main column relaxes
  to max-w-xl on desktop.
- **FIXED (Diabetes-specialist finding, highest severity)**: body-map tap logged a
  hardcoded 6 u bolus — fabricated dosing data in a medical record. Now a two-step
  flow: tap selects the site, units are confirmed (defaulting to the last real bolus,
  bounds-checked 0.5–100 u) before anything is written.
- **FIXED**: weekly medications (Ozempic) had reminders but no way to log a dose, so
  "overdue" could never clear. Meds screen now has "Log dose", resetting the 7-day clock.

## 🧹 Refactoring
- **FIXED**: three near-identical stat-card locals (Weight `Stat`, Profile `Mini`,
  Insights `Metric`) consolidated into `components/app/stat-card.tsx`.
- Reports already share one shell/blocks/data layer; notification copy lives in one map.

## 🚀 Deployment
- `DEPLOYMENT.md`: step-by-step Vercel + Supabase (migrations, extensions, Vault,
  edge functions, env vars, redirect URLs) plus a 5-minute verification checklist.
- Envless builds run as the seeded local demo — preview deployments work out of the box.

**Verdict**: with the fixes above, ready to deploy. Standing caveats, stated plainly:
`mailto:` email path (no sending service), demo PIN screen is cosmetic until Supabase
is connected, refill counts are seed data (no pharmacy integration), and the app
remains a tracker — it records and notices; it never doses or diagnoses.

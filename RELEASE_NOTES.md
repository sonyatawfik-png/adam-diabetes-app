# GlucoTrack Pro 3.0.1 — Release Notes

**Release type:** Production readiness audit release. No new features.

## For the person deploying
Two findings in this audit were release-blocking; both are fixed and both
matter to you:

1. **The app is now installable.** The PWA manifest existed nowhere — "Add
   to Home Screen" produced a bookmark, not an app, and iPhone notifications
   were impossible. Fixed; INSTALLATION.md walks each phone through it.
2. **Database privacy walls are now actually on.** The original database
   script *described* the per-user security model in comments but never
   applied it to the 23 core tables. New setups (current `setup/01`) include
   it automatically. **If you created the database before this release, run
   `setup/10_security_update.sql` once — copy, paste, Run.** No data changes.

Also fixed: a bug that broke brand-new database deployments at script 8, two
subtle React timing bugs, one screen-reader issue, and the server settings
needed for family emergency push (see `.env.example`).

## Quality evidence
- 61 routes build with strict TypeScript and zero ESLint warnings
- 33 executable QA checks pass (`npx tsx qa/harness.test.ts` and
  `qa/harness2.test.ts`) — covering the meter CSV parser against hostile
  files, Apple Health parsing, Bluetooth SFLOAT decoding, inventory
  arithmetic, and the assistant's safety guarantees (no dose advice, no
  diagnosis, in any sentence it can produce)
- Every internal link verified against the route tree; every environment
  variable cross-checked against documentation; every migration re-audited
  for Row Level Security coverage

## The standing promises, unchanged
GlucoTrack records and notices. It never doses, never diagnoses, and in an
emergency the answer is always 000 — the app says so itself, on the screen
built for the stranger who might one day be holding Adam's phone.

# Changelog

All notable changes to GlucoTrack Pro. Generated from `lib/version.ts` — the same list the in-app "What's New" sheet shows Adam.

## 3.0.0 — The Safety Centre
- Your personal safety plan — people, places, and your own instructions
- An emergency screen built for whoever is helping you: huge buttons, plain words, works offline
- Calm step-by-step guides for lows and highs, ready before they're needed
- High-contrast mode, and family you trust with emergencies can now see your plan

## 2.2.0 — An assistant that knows its place
- Ask about your own data — fasting trends, missed logs, what's coming up
- Every answer is computed from your log, so it can't make things up
- It will never discuss doses — those questions get pointed at your care team
- One quiet observation on the dashboard, more when you ask

## 2.1.0 — Talking to your phone's health app
- Per-type sharing switches — steps, sleep, weight, BP and more, each explained plainly
- Import your Apple Health export today; automatic sync arrives with the app-store version
- Disagreements between phone and app wait for YOUR decision — nothing is overwritten silently
- Weight and BP you log here queue up to write back to your phone

## 2.0.0 — Your meter, connected
- Pull readings straight from Bluetooth meters (standard profile, any brand)
- Import any meter software's CSV — columns detected automatically
- Photo import: snap the screen, confirm the number
- Everything is reviewed by you before it saves, and every import is on the record

## 1.9.0 — Reports your doctor will actually read
- Professional cover page and executive summary on every report
- Two new documents: Hospital Summary and a one-page Emergency Summary
- Fortnight-on-fortnight trend analysis, Australian A4 and DD/MM dates
- Your own notes print with the report — your voice belongs in the file

## 1.8.0 — Reminders that don't give up
- Check-in times are now yours to set — reminders follow your day
- Missed something? Gentle repeats until it's done
- Low-glucose alerts escalate until acknowledged — and reach family
- A test button, and a report showing what actually gets seen

## 1.7.0 — Never run out
- Medication supply tracker — stock counts down from what you log
- Warnings before anything runs low, urgent flags before it runs out
- Expiry dates watched; refills logged with batch and cost
- Usage and cost projections in the Medication Report

## 1.6.0 — Family sharing
- Invite people you trust — each gets their own login
- You choose exactly what each person can see, and can change it any time
- Optional emergency alerts: family hears about a low the moment you log it
- Every sharing change is kept on the record

## 1.5.0 — Made for you, Adam
- Plain words everywhere — no medical jargon on any screen you read
- A one-minute guide for overwhelmed days (More → How this works)
- Gentler low-glucose help: you first, the log second
- Every medication now says what it's for, in one sentence

## 1.4.0 — Reminders your way
- Eleven customisable reminders — insulin, Ozempic day, checks and more
- Quiet hours (lows always come through) and snoozing from the banner
- Achievements, daily streaks and a little confetti when goals land
- Large-text and colour-blind-friendly modes

## 1.3.0 — Ten professional reports
- GP, endocrinologist, periodic and topic reports — print, share, email

## 1.2.0 — The app got smart
- Automatic averages, estimated HbA1c, trends and pattern alerts

## 1.1.0 — Your data, everywhere
- Accounts, offline-first sync, nightly backups, push notifications

## 1.0.0 — Hello, GlucoTrack
- Four daily checks, trackers, graphs and the Doctor Summary

## 3.0.7 — Production freeze fix (critical)
- Fixed the main-thread livelock after the first successful sync: a no-op store write (e.g. an already-delivered reminder) still notified every subscriber, and a db-dependent effect answered each notify with another no-op write — notify→effect→write→notify, forever. mutate() is now a true no-op when nothing changed. Regression test added (qa/freeze-repro.test.ts).

## 3.0.6 — Final production audit
- Production error boundaries: crashes now show a calm recovery screen ("your data is safe") instead of a blank page; friendly 404; quiet loading state
- Rate limiting: invitation emails capped durably (10/hour, database-counted) with burst brakes on the assistant and test-notification routes

## 3.0.5 — Authentication audit
- Sign out now clears this device's local data (privacy on shared devices; prevents one account's data merging into the next)
- Fixed PWA install for signed-out users (middleware was gating manifest.json)
- Magic links no longer create accounts for typo'd emails
- Signed-out API calls get proper 401s instead of HTML redirects; login "next" hardened against open redirects; signed-in visitors to /login go straight into the app

## 3.0.4 — Authentication experience
- Forgot password: reset link from the sign-in screen, new /auth/reset page to choose a new password (expired links get a graceful path back)
- Magic link visually separated behind an "or" divider — three distinct journeys: password sign-in / create account / passwordless

## 3.0.3 — Authentication hotfix
- Sign-in no longer auto-creates accounts on failure (Supabase returns the same error for wrong password and unknown email; the old flow misread it, told existing users "Account created", and burned email rate limits)
- Sign-in and account creation are now separate, explicit choices; wrong credentials say "Incorrect email or password."; unconfirmed accounts get a friendly confirmation reminder; other errors show Supabase's real message

## 3.0.2 — Database setup hotfix
- setup/01 failed on clean projects (family policy referenced a table from setup/04) — fixed architecturally and verified by executing the full script chain against a real PostgreSQL 16 instance

## 3.0.1 — Production audit
- PWA manifest created and linked — the app is now actually installable (release-blocking fix)
- Row Level Security materialised on all 23 core tables (release-blocking fix — see setup/10)
- Migration 0010 function-name mismatch fixed (fresh deploys no longer fail)
- VAPID server variables documented for Vercel (family emergency push)
- ESLint configured; two stale-closure hook bugs and one ARIA violation fixed
- Executable QA harness added (qa/) — 33 checks over parsers, clinical math and safety guarantees

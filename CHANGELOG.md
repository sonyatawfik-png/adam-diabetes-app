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

## 3.0.1 — Production audit (this release)
- PWA manifest created and linked — the app is now actually installable (release-blocking fix)
- Row Level Security materialised on all 23 core tables (release-blocking fix — see setup/10)
- Migration 0010 function-name mismatch fixed (fresh deploys no longer fail)
- VAPID server variables documented for Vercel (family emergency push)
- ESLint configured; two stale-closure hook bugs and one ARIA violation fixed
- Executable QA harness added (qa/) — 33 checks over parsers, clinical math and safety guarantees

/**
 * Version management — one source of truth for the version string,
 * release notes, and the "what's new" sheet shown once per upgrade.
 */
export const APP_VERSION = "3.0.1";
export const BUILD_DATE = "2026-08-05";

/** Release notes, newest first — rendered by the What's New sheet and About. */
export const CHANGELOG: { version: string; title: string; notes: string[] }[] = [
  { version: "3.0.0", title: "The Safety Centre", notes: [
    "Your personal safety plan — people, places, and your own instructions",
    "An emergency screen built for whoever is helping you: huge buttons, plain words, works offline",
    "Calm step-by-step guides for lows and highs, ready before they're needed",
    "High-contrast mode, and family you trust with emergencies can now see your plan"
  ]},
  { version: "2.2.0", title: "An assistant that knows its place", notes: [
    "Ask about your own data — fasting trends, missed logs, what's coming up",
    "Every answer is computed from your log, so it can't make things up",
    "It will never discuss doses — those questions get pointed at your care team",
    "One quiet observation on the dashboard, more when you ask"
  ]},
  { version: "2.1.0", title: "Talking to your phone's health app", notes: [
    "Per-type sharing switches — steps, sleep, weight, BP and more, each explained plainly",
    "Import your Apple Health export today; automatic sync arrives with the app-store version",
    "Disagreements between phone and app wait for YOUR decision — nothing is overwritten silently",
    "Weight and BP you log here queue up to write back to your phone"
  ]},
  { version: "2.0.0", title: "Your meter, connected", notes: [
    "Pull readings straight from Bluetooth meters (standard profile, any brand)",
    "Import any meter software's CSV — columns detected automatically",
    "Photo import: snap the screen, confirm the number",
    "Everything is reviewed by you before it saves, and every import is on the record"
  ]},
  { version: "1.9.0", title: "Reports your doctor will actually read", notes: [
    "Professional cover page and executive summary on every report",
    "Two new documents: Hospital Summary and a one-page Emergency Summary",
    "Fortnight-on-fortnight trend analysis, Australian A4 and DD/MM dates",
    "Your own notes print with the report — your voice belongs in the file"
  ]},
  { version: "1.8.0", title: "Reminders that don't give up", notes: [
    "Check-in times are now yours to set — reminders follow your day",
    "Missed something? Gentle repeats until it's done",
    "Low-glucose alerts escalate until acknowledged — and reach family",
    "A test button, and a report showing what actually gets seen"
  ]},
  { version: "1.7.0", title: "Never run out", notes: [
    "Medication supply tracker — stock counts down from what you log",
    "Warnings before anything runs low, urgent flags before it runs out",
    "Expiry dates watched; refills logged with batch and cost",
    "Usage and cost projections in the Medication Report"
  ]},
  { version: "1.6.0", title: "Family sharing", notes: [
    "Invite people you trust — each gets their own login",
    "You choose exactly what each person can see, and can change it any time",
    "Optional emergency alerts: family hears about a low the moment you log it",
    "Every sharing change is kept on the record"
  ]},
  { version: "1.5.0", title: "Made for you, Adam", notes: [
    "Plain words everywhere — no medical jargon on any screen you read",
    "A one-minute guide for overwhelmed days (More → How this works)",
    "Gentler low-glucose help: you first, the log second",
    "Every medication now says what it's for, in one sentence"
  ]},
  { version: "1.4.0", title: "Reminders your way", notes: [
    "Eleven customisable reminders — insulin, Ozempic day, checks and more",
    "Quiet hours (lows always come through) and snoozing from the banner",
    "Achievements, daily streaks and a little confetti when goals land",
    "Large-text and colour-blind-friendly modes"
  ]},
  { version: "1.3.0", title: "Ten professional reports", notes: [
    "GP, endocrinologist, periodic and topic reports — print, share, email" ]},
  { version: "1.2.0", title: "The app got smart", notes: [
    "Automatic averages, estimated HbA1c, trends and pattern alerts" ]},
  { version: "1.1.0", title: "Your data, everywhere", notes: [
    "Accounts, offline-first sync, nightly backups, push notifications" ]},
  { version: "1.0.0", title: "Hello, GlucoTrack", notes: [
    "Four daily checks, trackers, graphs and the Doctor Summary" ]}
];

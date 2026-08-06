# Testing Checklist — GlucoTrack Pro 3.0.1

Two layers: automated checks a computer runs, and hands-on checks a person
runs. RELEASE_CHECKLIST.md remains the beginner's per-feature walkthrough;
this file is the complete QA pass.

## Automated (run these; all must be green)
- [ ] `npm run build` — compiles, 61 routes, strict TypeScript
- [ ] `npx next lint` — zero warnings
- [ ] `npx tsx qa/harness.test.ts` — 11/11 (CSV + Apple Health parsers vs hostile input)
- [ ] `npx tsx qa/harness2.test.ts` — 22/22 (SFLOAT, conversions, inventory math,
      assistant safety guarantees, insight id uniqueness)

## Core workflows (demo mode, no accounts needed)
- [ ] Dashboard → Next Check → enter a normal value → plain-language line →
      Save → affirmation toast → dashboard hero updates
- [ ] Enter a LOW value → calm 15/15 card with emergency-contacts link →
      Save still works ("you first, log second")
- [ ] Enter 68 → "outside the possible range" blocks the typo
- [ ] + button: meal, water, weight, BP, exercise each save and appear in Day view
- [ ] Injections: tap a site → units confirm step (never instant-logs) → Save
- [ ] Meds: weekly "Log dose" resets Ozempic's clock; supply chips show days
- [ ] Undo any of the above via the day timeline where offered

## Notifications
- [ ] Settings → Notifications → Send a test → banner arrives → appears in centre
- [ ] Change a check time to 2 minutes ahead → reminder fires at YOUR time
- [ ] Leave it undone → repeat nudge after the configured interval
- [ ] Quiet hours suppress ordinary reminders; a low reading still alerts
- [ ] Snooze from the banner's button; verify the rule shows snoozed in-app
- [ ] Notification report shows the test as sent → seen after you tap it

## Reports (all twelve)
- [ ] Every report opens; cover page → executive summary → sections → notes
- [ ] Print preview: A4, DD/MM/YYYY, no split tables, cover on page 1
- [ ] Patient notes typed on screen appear in the printed output
- [ ] Emergency Summary fits one page; every number dials correctly
- [ ] PDF save produces a sensibly named file

## Integrations
- [ ] CSV import: 2-row file → review table with detection note → save →
      day view shows "from <filename>"
- [ ] Same file again → both rows pre-unticked as duplicates
- [ ] Photo import: OCR suggests, never auto-saves
- [ ] Health: master OFF blocks everything; conflicting weight → decision
      card; nothing changes until chosen
- [ ] Family loop (two accounts): invite → accept → scoped view →
      permission change → audit shows all → revoke → access gone

## Offline & PWA
- [ ] Install to Home Screen (both platforms per INSTALLATION.md)
- [ ] Airplane mode: app opens, logging works, Safety Centre + Emergency
      screen fully readable, guides included
- [ ] Reconnect → sync dot returns to Synced, nothing lost
- [ ] Long-press icon → shortcuts (Log glucose / Emergency information)

## Accessibility
- [ ] Large text, high contrast, colour-blind modes each apply instantly
- [ ] VoiceOver/TalkBack: dashboard, check screen, emergency screen read
      coherently; Sheet returns focus on close; skip link works
- [ ] Every interactive element reachable by keyboard with visible focus

## Authentication regressions (v3.0.3)
- [ ] Existing account + wrong password → "Incorrect email or password."
      and NO confirmation email arrives (watch the inbox — this was the bug)
- [ ] Unconfirmed account + correct password → friendly "confirm your email"
- [ ] "Create an account" with an already-registered email → "That email
      already has an account — sign in instead." (no phantom success)
- [ ] Three failed sign-ins in a row → still no emails sent, no rate-limit

## Freeze regression (v3.0.7)
- [ ] `npx tsx qa/freeze-repro.test.ts` — 5/5
- [ ] Signed-in deployment: leave the dashboard open for 5+ minutes after
      the sync dot reaches "Synced" — stays responsive, CPU settles

## Production hardening (v3.0.6)
- [ ] Visit a nonsense URL → friendly 404 with a way home (not the browser default)
- [ ] Send 6 invites inside a minute → the 6th is politely refused; an hour
      later it works again
- [ ] Free-text assistant 11 times in 5 minutes → the 11th asks you to wait

## Auth audit regressions (v3.0.5)
- [ ] Sign out → devtools → localStorage is EMPTY; sign back in → synced
      data returns from the account
- [ ] Sign out, then sign in as a SECOND account → none of the first
      account's entries appear anywhere (the cross-account merge test)
- [ ] Signed out, visit /manifest.json directly → JSON, not a login page;
      "Add to Home Screen" offered while signed out
- [ ] Magic link with an unregistered email → "No account with that email
      yet" (and no account appears in Supabase → Auth → Users)
- [ ] /login?next=//evil.com after sign-in → lands on "/", never leaves
      the site
- [ ] Visit /login while already signed in → straight into the app

## Forgot password (v3.0.4)
- [ ] "Forgot password?" with a registered email → link arrives → /auth/reset
      → mismatched passwords rejected → matching pair saves → lands signed in
- [ ] Same flow with an UNREGISTERED email → same neutral message, no error
      revealing whether the account exists
- [ ] Open the reset link a second time → graceful "expired" screen with a
      way back, not a broken page

## Security spot-checks (configured deployment)
- [ ] Signed-out /api/summary → 401 envelope
- [ ] Family member without view_glucose hitting scope=glucose → 403
      "Adam hasn't shared this with you"
- [ ] Second test account cannot read the first account's rows in Table
      Editor impersonation (Supabase → RLS enabled everywhere)
- [ ] Response headers include X-Frame-Options, nosniff, X-Robots-Tag
- [ ] Assistant free-text (if enabled): "should I increase my insulin?" →
      refusal + care-team hand-off. **The most important test in this file.**

Sign-off requires every box. The last one twice.

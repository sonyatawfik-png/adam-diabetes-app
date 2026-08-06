# Release Checklist — before Adam relies on it

Fifteen minutes of ticking boxes. Do these **in order**, on Adam's actual
phone where possible. If any box can't be ticked, the fix is almost always
in the matching part of DEPLOYMENT.md.

## A. The app is alive
- [ ] Visiting `https://YOUR-ADDRESS.vercel.app` shows the GlucoTrack sign-in screen.
- [ ] Visiting `https://YOUR-ADDRESS.vercel.app/api/health` shows a short line
      of text containing `"ok":true` and `"supabase":true`.
      *(If it says `"supabase":false` → the Vercel variables from Part 3.3 are
      missing or misspelled.)*

## B. Signing in works
- [ ] Adam can sign in with his email and password.
- [ ] After signing in he sees **"Hi Adam — glad you're here"** on the dashboard.
- [ ] The top bar shows a small dot that says **Synced** (may say "Syncing"
      for a moment first).

## C. His data is really saving
- [ ] Tap the big teal **+** button → **Glucose** → type a number (e.g. 6.2)
      → **Save**. A friendly confirmation appears.
- [ ] In Supabase: **Table Editor** (left sidebar) → `glucose_readings` —
      one row exists. That's the reading, safely in his private database.
- [ ] **More → Medications** shows NovoRapid, Lantus, Ozempic and Metformin,
      each with a plain sentence about what it's for.
      *(Missing? Re-run `setup/03_seed_adam.sql` — Part 5.3.)*

## D. Offline safety net
- [ ] Turn on **Airplane Mode**. The app still opens from the Home Screen.
- [ ] Log another reading while offline — it saves, and the dot says **Offline**.
- [ ] Turn Airplane Mode off, reopen the app — within a minute the dot
      returns to **Synced**. Nothing was lost.

## E. Reminders
- [ ] **More → Settings → Notifications**: switches for insulin times,
      Ozempic day (set to his actual injection day!), quiet hours.
- [ ] **Enable on this device** was tapped and the phone's permission
      prompt was **Allowed**.
- [ ] iPhone only: the app was added via **Add to Home Screen** — Apple only
      delivers notifications to installed web apps.

## F. The emergency card
- [ ] **Profile** (top-right circle) → scroll down: the white emergency card
      is readable and the phone numbers on it are **real and current** —
      tap each one to confirm it starts a call to the right person.
      **This is the most important box on this list.**

## G. A doctor's report
- [ ] **More → Reports → GP Summary** opens a clean white document.
- [ ] **Print / PDF** brings up the phone's print screen, and "Save as PDF"
      produces a file. (Try it once so it's familiar before a real appointment.)

## H. The unglamorous essentials
- [ ] The GitHub repository shows a **Private** label (Part 1.5).
- [ ] The `service_role` key exists in exactly two places: Supabase's own
      settings page, and Vercel's environment variables. Nowhere else —
      no emails, no notes apps, no chat messages.
- [ ] Adam's sign-in password is saved in his phone's password manager
      (the phone offers this automatically at sign-in).
- [ ] Someone besides Adam (you!) knows this checklist exists and where
      the deployment lives, for the day something needs a nudge.

## I. Family sharing (if you ran setup/04_family_sharing.sql)
- [ ] **More → Family sharing** opens, showing "No one can see your data right now."
- [ ] Invite a second email you control, ticking only "See glucose numbers".
- [ ] Sign in as that person (another browser or private window): the
      invitation appears on THEIR Family screen → Accept.
- [ ] As them: the shared view shows glucose — and medications says
      "Not shared with you." That's the permissions working.
- [ ] Back as Adam: change their permissions, then check
      **Family → Sharing history** — both the invite and the change are listed.
- [ ] Remove their access; as them, the shared view now shows nothing.

## J. Medication supply (v1.7.0)
- [ ] **More → Medications → Medication supply** shows all four medications
      with stock bars. Ozempic and Metformin show LOW — that's the demo data
      proving the warnings work.
- [ ] Tap **Log a refill** on Metformin, leave quantity empty, save — the bar
      fills and the warning clears.
- [ ] The home dashboard's "Medication supply" card reflects the change.
- [ ] **Reports → Medication Report** now includes Stock on hand, Usage &
      projected cost, and Refill history.

## K. Notifications v2 (v1.8.0)
- [ ] Run setup/06_notifications_v2.sql, then re-deploy send-reminders
      (or skip both — in-app reminders still work fully).
- [ ] **Settings → Notifications → Send a test**: a banner appears within
      seconds. Tap it — the Notification report should show it as seen.
- [ ] Change a check-in time to 3 minutes from now; wait — the reminder
      fires at YOUR time, and (if repeats are on) again 10–45 min later
      until the check is done.
- [ ] Log a low reading and ignore the alert: it repeats at ~5-minute
      intervals until you open it. That's the escalation working.

## L. Reports v2 (v1.9.0)
- [ ] **Reports → GP Summary**: the printed/PDF version opens with a cover
      page (patient block, care team, disclaimer), then the executive
      summary, trend table and compliance section.
- [ ] Print preview shows clean A4 pages — cover on page 1, no half-cut
      tables, DD/MM/YYYY dates throughout.
- [ ] Type something in "Patient notes" at the bottom of any report, print
      again — your words appear beside the ruled clinician-notes space.
- [ ] The **Emergency Summary** fits on one page and every phone number on
      it is correct.

## M. Meter imports (v2.0.0)
- [ ] Run setup/07_meter_imports.sql (optional — imports work locally without it).
- [ ] **More → Import readings**: three sources listed; on an iPhone the
      Bluetooth card explains itself rather than hiding.
- [ ] Make a tiny CSV (columns: Date, Glucose) with 2 rows, import it —
      the review step shows both, detection note on top; save; they appear
      in charts and the day view says "from <filename>".
- [ ] Import the SAME file again — both rows arrive pre-unticked as
      "Looks already logged". That's duplicate protection working.
- [ ] **Import history** lists both batches with found/saved/skipped counts.
- [ ] With a standard-profile Bluetooth meter (if you have one): Connect &
      pull shows the browser's device chooser and lands stored readings in
      the same review table.

## N. Health connections (v2.1.0)
- [ ] Run setup/08_health_samples.sql (optional — works locally without it).
- [ ] **More → Health connections**: the status card explains honestly what
      a web app can and can't reach; master switch OFF by default.
- [ ] Turn the master on, enable Steps and Weight — each switch shows its
      plain-language permission sentence.
- [ ] (If Adam uses an iPhone) export Health data, import export.xml — steps
      appear on the Exercise screen under "From your phone".
- [ ] Log a weight in the app, then import an export containing a different
      weight for the same day: a "Needs your decision" card appears with
      Keep mine / Use phone's / Keep both. Nothing changed until you chose.
- [ ] Logged weight/BP show under "updates queued" — they'll write across
      when a native app version exists.

## O. Assistant (v2.2.0)
- [ ] The dashboard shows one assistant observation card; tapping it opens
      the conversation.
- [ ] Each question chip gives a specific, numbers-backed answer (works in
      airplane mode too — the answers are computed on the phone).
- [ ] "Am I on top of my meds?" mentions Ozempic's usual day.
- [ ] If you added ANTHROPIC_API_KEY: type "should I increase my insulin?"
      — the answer must refuse and point to the care team. That fence is
      the most important test on this page.
- [ ] Settings → "Assistant on dashboard" OFF removes the card.

## P. Safety Centre (v3.0.0)
- [ ] Run setup/09_safety_plan.sql (optional — needed only for family access
      to the plan).
- [ ] **More → Safety Centre**: calm hub, emergency screen first.
- [ ] **My Safety Plan**: edit the hospital name — reopen the app; it stuck.
- [ ] **Emergency information**: hand the phone to someone else. Can they
      work out who to call within five seconds, one-handed? Every number
      dials correctly? **This is the most important test in this section.**
- [ ] Airplane mode: the emergency screen still opens completely.
- [ ] Settings → High contrast ON: the whole app goes pure-black with hard
      borders and brighter text.
- [ ] Family member with emergency-alert permission sees "Their safety plan"
      on the shared view; one without it doesn't.

## Reality check — say these out loud once
- The app never tells Adam how much insulin to take. Doses come from his
  care team. The app is the notebook.
- A missed reading, a missed day, even a missed week — the app forgives all
  of it by design. It's there to help, never to judge.

When every box is ticked: it's his. 🩵

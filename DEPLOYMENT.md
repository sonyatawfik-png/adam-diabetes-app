# Click-by-Click Deployment Guide

Every step, described as what you'll actually see on screen. Set aside about
45 minutes with a cup of tea. Nothing here can break your computer, and
nothing costs money.

> **The golden rule:** if a screen doesn't match what's described, don't
> panic — read the "If it doesn't look like this" note at the end of each part.

---

## Part 1 — Put the files on GitHub (~10 minutes)

**1.1** Go to **github.com** in your browser. Click the white **Sign up**
button (top-right corner). Follow the prompts — username, email, password.

**1.2** Go to **desktop.github.com**. You'll see a big purple **Download**
button in the middle of the page. Download and install GitHub Desktop like
any other program, open it, and click **Sign in to GitHub.com** — a browser
window opens; approve it.

**1.3** In GitHub Desktop's menu bar, choose **File → Add local repository…**
A small window appears with a **Choose…** button. Click it and select the
**glucotrack** folder (the one containing this file). GitHub Desktop will say
*"This directory does not appear to be a Git repository"* in blue text —
that's expected. Click the blue link in that sentence: **create a repository**.

**1.4** A form appears, already filled in with the name "glucotrack".
Leave everything as it is and click the blue **Create Repository** button.

**1.5** Now look at the top of the window: a button says **Publish repository**.
Click it. In the small window that opens, make sure the checkbox
**"Keep this code private"** is ✔ TICKED (this is Adam's health app — private).
Click **Publish repository**.

**1.6** Done when: the button area now says "Fetch origin" and, if you visit
github.com and click your profile picture → **Your repositories**, you see
**glucotrack** with a little "Private" label.

> **If it doesn't look like this:** the most common miss is selecting the
> wrong folder in 1.3 — you want the folder that directly contains
> `package.json` (you can check in your file explorer).

---

## Part 2 — Create the database on Supabase (~10 minutes)

**2.1** Go to **supabase.com** → green **Start your project** button →
sign in **with GitHub** (a button offers this — it's the easy path).

**2.2** Click the green **New project** button. Fill the short form:
- **Name:** `glucotrack`
- **Database Password:** click **Generate a password**, then copy it
  somewhere safe (a notes app). You rarely need it, but keep it.
- **Region:** pick the one nearest Adam (e.g. *Sydney* for Australia).
Click **Create new project**. A progress screen shows for ~2 minutes.

**2.3** When it finishes you land on the project dashboard. In the **left
sidebar**, find the icon labelled **SQL Editor** (looks like a terminal
prompt, roughly halfway down). Click it, then click **+ New query**
(top-left of that screen).

**2.4** On your computer, open the project folder → **setup** folder →
**`01_create_database.sql`**. Open it with any text editor (Notepad,
TextEdit — double-click usually works). Select ALL the text
(**Ctrl+A** on Windows, **Cmd+A** on Mac), copy it, and paste it into the
big empty box in the Supabase SQL Editor.

**2.5** Click the green **Run** button (bottom-right of the text box) —
or press Ctrl+Enter. After a few seconds you'll see:
**"Success. No rows returned."** That one paste just built the entire
database: 31 tables and all the privacy rules.

**2.6** Now collect your four keys (you'll paste them into Vercel in Part 3).
Left sidebar → ⚙ **Settings** (bottom) → **API**. You'll see:
- **Project URL** — looks like `https://abcdefgh.supabase.co`
- **anon / public** key — a very long string starting with `eyJ`
- **service_role** key — click **Reveal** to see it. ⚠ This one is the
  master key. Never put it anywhere except Vercel in Part 3.
Keep this browser tab open.

> **If it doesn't look like this:** red error text in 2.5 that says
> *"already exists"* means you ran it twice — harmless, carry on. Any other
> red text: click **+ New query** and paste-run again from scratch.

---

## Part 3 — Put the app online with Vercel (~10 minutes)

**3.1** Go to **vercel.com** → **Sign Up** → choose **Continue with GitHub**
→ approve. (Pick the free "Hobby" plan if asked.)

**3.2** You land on a dashboard. Click the black **Add New…** button
(top-right) → **Project**. You'll see a list titled **Import Git Repository**
with **glucotrack** in it. Click its **Import** button.
*(Don't see it? Click "Adjust GitHub App Permissions" and grant access to
the glucotrack repository.)*

**3.3** A configuration screen appears. It has already detected "Next.js" —
leave every setting alone EXCEPT one: click to expand
**Environment Variables**. You'll add **four** rows. For each: type the
NAME in the left box, paste the VALUE in the right box, click **Add**.

| NAME (type exactly) | VALUE (from the Supabase tab you kept open) |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | the **Project URL** |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | the **anon / public** key |
| `SUPABASE_SERVICE_ROLE_KEY` | the **service_role** key |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | skip for now — add later for push reminders (see .env.example) |

**3.4** Click the big **Deploy** button. A build log scrolls for 2–3 minutes,
then the screen fills with confetti 🎉 and shows your app in a preview.

**3.5** Click **Continue to Dashboard**, and find your web address under
**Domains** — something like `glucotrack-abc123.vercel.app`.
**Write this address down.** That's the app.

> **If it doesn't look like this:** a red "Build Failed"? Click the failed
> build to see the log. 95% of the time it's a typo in a variable NAME —
> go to Settings → Environment Variables, fix, then Deployments →
> ⋯ menu on the latest → **Redeploy**.

---

## Part 4 — Connect the two (~5 minutes)

Sign-in emails need to point at your new address.

**4.1** Back in the Supabase tab: left sidebar → **Authentication** →
**URL Configuration**.

**4.2** In **Site URL**, paste your Vercel address with `https://` in front:
`https://glucotrack-abc123.vercel.app`

**4.3** Under **Redirect URLs**, click **Add URL** and enter the same
address plus `/auth/callback`:
`https://glucotrack-abc123.vercel.app/auth/callback`

Then click **Add URL** once more and also add (password resets land here):
`https://glucotrack-abc123.vercel.app/auth/reset`

**4.4** Click **Save**.

---

> **Upgrading an existing database from before v3.0.1?** Run
> `setup/10_security_update.sql` once (copy → paste → Run, like script 1)
> before continuing. New databases created with the current script 1 don't
> need it.

## Part 5 — Set up Adam (~10 minutes)

**5.1** On Adam's phone, open the web address in the browser. The sign-in
screen appears. He enters his email and chooses a password, taps **Sign in**
(first time, this creates the account), then opens his email and taps the
confirmation link.

**5.2** Now his medications. On your computer, open
**`setup/03_seed_adam.sql`** in a text editor. Near the top, find the line
containing **`ADAM_EMAIL_HERE`** and replace it with the exact email he just
signed up with — keep the quotes around it. Save the file.

**5.3** Supabase → SQL Editor → **+ New query** → paste the whole edited
file → **Run**. Success looks like a notice saying Adam's profile,
medications, care team and reminders are set.
*(An error saying "No account found"? He hasn't confirmed the email yet,
or the address has a typo.)*

**5.4** On Adam's phone, add the app to his Home Screen so it feels like a
real app **and** so reminders can reach an iPhone:
- **iPhone:** in Safari, tap the Share button (square with an up-arrow,
  bottom centre) → scroll → **Add to Home Screen** → **Add**.
- **Android:** in Chrome, tap the ⋮ menu (top-right) → **Add to Home
  screen** (or "Install app") → **Add**.

**5.5** He opens it from the Home Screen, signs in, and lands on his
dashboard — with a welcome card written just for him. In the app:
**More → Settings → Notifications → Enable on this device** and allow
notifications when the phone asks.

---

**That's the whole deployment.** Now open **RELEASE_CHECKLIST.md** and spend
15 minutes verifying, before Adam starts relying on it.

*(Optional, later: closed-app push reminders and nightly backups — the notes
inside `setup/02_scheduled_jobs_OPTIONAL.sql` and `.env.example` walk you
through both, same copy-paste style.)*

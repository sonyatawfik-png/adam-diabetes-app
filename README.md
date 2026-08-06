# GlucoTrack Pro 🩵

A private diabetes companion built for Adam — it remembers his glucose numbers,
reminds him about insulin and Ozempic, and turns everything into tidy reports
for his doctors. It speaks plain language, works offline, and never gives
medical advice: **it's a notebook that pays attention, not a doctor.**

This guide gets it onto the internet, on Adam's phone, in about **45 minutes**,
with **no programming experience needed**. You'll click buttons and copy-paste —
that's all.

---

## What you'll create (all free)

| Account | What it does | Cost |
|---|---|---|
| **GitHub** (github.com) | Holds the app's files | Free |
| **Supabase** (supabase.com) | Adam's private database — where his numbers live | Free |
| **Vercel** (vercel.com) | Puts the app on the internet | Free |

Use the **same email address** for all three — it keeps things simple.

---

## The five steps

Each step below has a click-by-click walkthrough in **DEPLOYMENT.md** —
open both files side by side. Here's the shape of the journey:

### Step 1 — Put the files on GitHub (~10 min)
Install the free **GitHub Desktop** app (desktop.github.com), sign in,
and publish this project folder as a *private* repository. No commands,
just the app's buttons. → *DEPLOYMENT.md, Part 1.*

### Step 2 — Create the database on Supabase (~10 min)
Make a Supabase project, then copy-paste **one file**
(`setup/01_create_database.sql`) into its SQL Editor and click **Run**.
That single paste builds every table and switches on every per-user privacy rule.
→ *DEPLOYMENT.md, Part 2.*

### Step 3 — Put the app online with Vercel (~10 min)
Import the GitHub repository into Vercel, paste in **four settings**
(they're like keys — the `.env.example` file explains each one),
and click **Deploy**. A couple of minutes later you have a web address.
→ *DEPLOYMENT.md, Part 3.*

### Step 4 — Connect the two (~5 min)
Tell Supabase your new web address (two boxes to fill in), so sign-in
emails point to the right place. → *DEPLOYMENT.md, Part 4.*

### Step 5 — Set up Adam (~10 min)
Adam signs up in the app with his email, then you run
`setup/03_seed_adam.sql` (after typing his email into it) — that fills in
his medications, his doctors, and his reminder times. He adds the app to
his phone's Home Screen, and he's ready. → *DEPLOYMENT.md, Part 5.*

Then walk through **RELEASE_CHECKLIST.md** — 15 minutes of ticking boxes
to make sure everything truly works before Adam relies on it.

---

## Good to know

- **Try before you deploy?** You can't easily — but the deployed app has a
  built-in demo mode, and every Vercel "preview" runs safely on pretend data.
- **Something broke?** Every screen in DEPLOYMENT.md has a "If it doesn't
  look like this" note. Nothing you can click will lose data or cost money.
- **Reminders while the app is closed** need one optional extra
  (`setup/02_scheduled_jobs_OPTIONAL.sql`) — skip it on day one; reminders
  already work whenever the app is open.
- **Curious how it's built?** TECHNICAL.md has the engineering story.
- **The important part:** this app records and notices. Insulin doses and
  treatment decisions always belong to Adam and his care team.

# Installing GlucoTrack on a Phone

The app lives at your web address (from DEPLOYMENT.md). Installing it to the
Home Screen makes it feel like a normal app **and is required for
notifications on iPhone.** Two minutes per phone.

## iPhone (iOS 16.4 or newer)
1. Open **Safari** (must be Safari) and go to your GlucoTrack address.
2. Sign in once.
3. Tap the **Share** button — the square with an arrow pointing up, in the
   middle of the bottom toolbar.
4. Scroll down the sheet that appears and tap **Add to Home Screen**.
5. Tap **Add** (top right). A GlucoTrack icon appears on the Home Screen.
6. **Open it from that icon from now on.** First launch: More → Settings →
   Notifications → **Enable on this device** → tap **Allow**.

## Android
1. Open **Chrome** and go to your GlucoTrack address; sign in once.
2. Chrome usually shows an **Install app** banner by itself — tap it.
   If not: tap the **⋮** menu (top right) → **Add to Home screen** →
   **Install**.
3. Open it from the new icon. Enable notifications the same way as above.

## What installing gets you
- Works offline — airplane mode, hospital basements, anywhere.
- Notifications while the app is closed (after "Enable on this device").
- The Safety Centre and Emergency screen available instantly, no network.
- Home-screen shortcuts (long-press the icon): **Log glucose** and
  **Emergency information**.

## Uninstalling / reinstalling
Delete the icon like any app. Data is safe — it lives in Adam's account,
and signing back in brings everything down again.

## Optional extras (each is one settings paste — see the files themselves)
| Want | Run once in Supabase |
|---|---|
| Reminders while the app is closed + nightly backups | `setup/02` (+ deploy edge functions) |
| Family sharing | `setup/04` |
| Supply tracking server mirror | `setup/05` |
| Delivery tracking & escalation | `setup/06` |
| Meter import history mirror | `setup/07` |
| Steps/sleep sync | `setup/08` |
| Safety Plan for family | `setup/09` |
| **Security update (pre-v3 databases only)** | **`setup/10`** |

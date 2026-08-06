"use client";
/**
 * Login — real Supabase auth when configured, demo unlock when not.
 *
 * Sign-in and account creation are SEPARATE, explicit intents (mode toggle).
 * Sign-in only ever calls signInWithPassword — never signUp. This replaced a
 * flow that auto-signed-up on "Invalid login credentials", which Supabase
 * returns for wrong passwords too (anti-enumeration), so existing users who
 * mistyped a password were told "Account created" and burned email quota.
 */
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase/client";
import { Fingerprint, Mail } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";

function LoginInner() {
  const router = useRouter();
  const params = useSearchParams();
  const configured = isSupabaseConfigured();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [msg, setMsg] = useState<string | null>(
    params.get("error") === "link_expired" ? "That link expired — request a fresh one." : null
  );

  /** Same-origin destinations only — "/foo" yes, "//evil.com" and URLs no. */
  const nextPath = (() => {
    const n = params.get("next") ?? "/";
    return n.startsWith("/") && !n.startsWith("//") ? n : "/";
  })();

  // Already signed in? Straight into the app — no second sign-in ritual.
  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) { router.replace(nextPath); router.refresh(); }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /**
   * Password sign-in — signInWithPassword ONLY, never signUp.
   * Error mapping:
   *  • "Email not confirmed"        → friendly confirmation reminder
   *  • "Invalid login credentials"  → "Incorrect email or password."
   *    (Supabase intentionally uses ONE message for unknown-email AND
   *     wrong-password, so no assumption about which — and no enumeration.)
   *  • anything else                → Supabase's real message, verbatim
   */
  async function signIn() {
    const supabase = getSupabase();
    if (!supabase) return;
    setBusy(true); setMsg(null);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (!error) { router.push(nextPath); router.refresh(); return; }
    const m = error.message.toLowerCase();
    if (m.includes("email not confirmed")) {
      setMsg("Please confirm your email first — we sent a link when the account was created. Check spam if it's hiding.");
    } else if (m.includes("invalid login credentials")) {
      setMsg("Incorrect email or password.");
    } else {
      setMsg(error.message);
    }
    setBusy(false);
  }

  /** Account creation — only ever runs when the person chose "Create account". */
  async function signUp() {
    const supabase = getSupabase();
    if (!supabase) return;
    setBusy(true); setMsg(null);
    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) {
      setMsg(error.message);                       // the real message, verbatim
    } else if (data.user && data.user.identities && data.user.identities.length === 0) {
      // Supabase's anti-enumeration "success" for an already-registered email.
      setMsg("That email already has an account — sign in instead.");
      setMode("signin");
    } else {
      setMsg("Account created — check your email to confirm, then sign in.");
      setMode("signin");
    }
    setBusy(false);
  }

  /** Forgot password — emails a reset link that lands on /auth/reset. */
  async function forgotPassword() {
    const supabase = getSupabase();
    if (!supabase) return;
    if (!email) { setMsg("Enter your email above first, then tap forgot password."); return; }
    setBusy(true); setMsg(null);
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${location.origin}/auth/callback?next=/auth/reset`
    });
    // Supabase answers success for unknown emails too (no enumeration) —
    // so the honest message is about the email, not the account.
    setMsg(error ? error.message : "If that email has an account, a reset link is on its way.");
    setBusy(false);
  }

  /** Passwordless: emails a one-tap link that lands on /auth/callback. */
  async function magicLink() {
    const supabase = getSupabase();
    if (!supabase || !email) { setMsg("Enter your email first."); return; }
    setBusy(true); setMsg(null);
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        emailRedirectTo: `${location.origin}/auth/callback`,
        // A sign-in convenience must never mint accounts — a typo'd email
        // would create an empty patient record and a confusing "welcome".
        shouldCreateUser: false
      }
    });
    setMsg(error
      ? (error.message.toLowerCase().includes("signups not allowed")
          ? "No account with that email yet — use Create an account first."
          : error.message)
      : "Link sent — check your email.");
    setBusy(false);
  }

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-6">
      <div className="w-full max-w-xs animate-rise text-center">
        <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-accent/15 text-3xl font-bold text-accent shadow-soft">G</div>
        <h1 className="text-title">GlucoTrack Pro</h1>
        <p className="mt-1 text-sm text-mute">
          {configured ? "Private by design — your data, your account." : "Your data stays on this device."}
        </p>

        {configured ? (
          <div className="mt-8 space-y-3 text-left">
            <Input type="email" placeholder="Email" aria-label="Email" autoComplete="email"
              value={email} onChange={e => setEmail(e.target.value)} />
            <Input type="password" placeholder="Password" aria-label="Password"
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              value={password} onChange={e => setPassword(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter") void (mode === "signup" ? signUp() : signIn()); }} />
            <Button variant="primary" size="lg" className="w-full" disabled={busy || !email || !password}
              onClick={mode === "signup" ? signUp : signIn}>
              {busy ? (mode === "signup" ? "Creating account…" : "Signing in…")
                    : (mode === "signup" ? "Create account" : "Sign in")}
            </Button>
            {mode === "signin" && (
              <button type="button" onClick={forgotPassword} disabled={busy}
                className="block w-full text-center text-xs font-semibold text-accent">
                Forgot password?
              </button>
            )}
            {/* Passwordless is a different journey — a quiet divider keeps it visibly separate. */}
            <div className="flex items-center gap-3 py-1" aria-hidden>
              <div className="hairline-t flex-1" /><span className="text-[11px] uppercase tracking-wider text-mute">or</span><div className="hairline-t flex-1" />
            </div>
            <Button size="lg" className="w-full" disabled={busy} onClick={magicLink}>
              <Mail className="h-5 w-5 text-accent" /> Email me a sign-in link
            </Button>
            <p className="text-center text-xs text-mute">
              {mode === "signin" ? "New here? " : "Already have an account? "}
              <button type="button" className="font-semibold text-accent"
                onClick={() => { setMode(mode === "signin" ? "signup" : "signin"); setMsg(null); }}>
                {mode === "signin" ? "Create an account" : "Sign in"}
              </button>
            </p>
          </div>
        ) : (
          <div className="mt-8 space-y-3">
            <Button variant="primary" size="lg" className="w-full" onClick={() => router.push("/")}>Unlock</Button>
            <Button size="lg" className="w-full" onClick={() => router.push("/")} aria-label="Unlock with biometrics">
              <Fingerprint className="h-5 w-5 text-accent" /> Use Face ID
            </Button>
            <p className="text-xs text-mute">Demo build — connect Supabase in .env to enable accounts and sync.</p>
          </div>
        )}
        {msg && <p role="status" className="mt-4 text-sm text-high">{msg}</p>}
      </div>
    </main>
  );
}

/** useSearchParams requires a Suspense boundary in the App Router. */
export default function LoginScreen() {
  return <Suspense fallback={null}><LoginInner /></Suspense>;
}

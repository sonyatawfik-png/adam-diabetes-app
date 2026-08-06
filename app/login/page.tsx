"use client";
/**
 * Login — real Supabase auth when configured, demo unlock when not.
 * Email + password with sign-up fallback, plus a magic-link path for people
 * who'd rather not have a password at all.
 */
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase/client";
import { Fingerprint, Mail } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

function LoginInner() {
  const router = useRouter();
  const params = useSearchParams();
  const configured = isSupabaseConfigured();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(
    params.get("error") === "link_expired" ? "That link expired — request a fresh one." : null
  );

  /** Password sign-in; on "no such user", offers sign-up transparently. */
  async function signIn() {
    const supabase = getSupabase();
    if (!supabase) return;
    setBusy(true); setMsg(null);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (!error) { router.push(params.get("next") ?? "/"); router.refresh(); return; }
    if (error.message.toLowerCase().includes("invalid login")) {
      // Unknown email or wrong password — try creating the account.
      const { error: upErr } = await supabase.auth.signUp({ email, password });
      if (!upErr) { setMsg("Account created — check your email to confirm, then sign in."); setBusy(false); return; }
      setMsg(upErr.message);
    } else {
      setMsg(error.message);
    }
    setBusy(false);
  }

  /** Passwordless: emails a one-tap link that lands on /auth/callback. */
  async function magicLink() {
    const supabase = getSupabase();
    if (!supabase || !email) { setMsg("Enter your email first."); return; }
    setBusy(true); setMsg(null);
    const { error } = await supabase.auth.signInWithOtp({
      email, options: { emailRedirectTo: `${location.origin}/auth/callback` }
    });
    setMsg(error ? error.message : "Link sent — check your email.");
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
            <Input type="password" placeholder="Password" aria-label="Password" autoComplete="current-password"
              value={password} onChange={e => setPassword(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter") void signIn(); }} />
            <Button variant="primary" size="lg" className="w-full" disabled={busy || !email || !password} onClick={signIn}>
              {busy ? "Signing in…" : "Sign in"}
            </Button>
            <Button size="lg" className="w-full" disabled={busy} onClick={magicLink}>
              <Mail className="h-5 w-5 text-accent" /> Email me a sign-in link
            </Button>
            <p className="text-center text-xs text-mute">New here? Sign in creates your account.</p>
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

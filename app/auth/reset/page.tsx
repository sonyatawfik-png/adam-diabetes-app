"use client";
/**
 * Password reset landing — where the "Forgot password?" email link arrives.
 * The recovery link came through /auth/callback, which exchanged it for a
 * session, so this page just needs a new password and updateUser().
 * Same visual grammar as /login: one small centred column, same components.
 */
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase/client";
import { KeyRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export default function ResetPasswordScreen() {
  const router = useRouter();
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [ready, setReady] = useState<boolean | null>(null);   // recovery session present?

  useEffect(() => {
    const supabase = getSupabase();
    if (!isSupabaseConfigured() || !supabase) { router.replace("/login"); return; }
    supabase.auth.getSession().then(({ data }) => setReady(Boolean(data.session)));
  }, [router]);

  /** Set the new password on the recovery session, then into the app. */
  async function save() {
    const supabase = getSupabase();
    if (!supabase) return;
    if (pw.length < 8) { setMsg("Use at least 8 characters."); return; }
    if (pw !== pw2) { setMsg("Those two don't match — try again."); return; }
    setBusy(true); setMsg(null);
    const { error } = await supabase.auth.updateUser({ password: pw });
    if (error) { setMsg(error.message); setBusy(false); return; }
    router.push("/");
    router.refresh();
  }

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-6">
      <div className="w-full max-w-xs animate-rise text-center">
        <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-accent/15 shadow-soft">
          <KeyRound className="h-7 w-7 text-accent" aria-hidden />
        </div>
        <h1 className="text-title">Choose a new password</h1>

        {ready === null && <p className="mt-4 text-sm text-mute">Checking your link…</p>}

        {ready === false && (
          <div className="mt-6 space-y-3">
            <p className="text-sm text-mute">
              This reset link has expired or was already used. Request a fresh
              one from the sign-in screen — it only takes a moment.
            </p>
            <Button variant="primary" size="lg" className="w-full" onClick={() => router.push("/login")}>
              Back to sign in
            </Button>
          </div>
        )}

        {ready && (
          <div className="mt-8 space-y-3 text-left">
            <Input type="password" placeholder="New password" aria-label="New password"
              autoComplete="new-password" value={pw} onChange={e => setPw(e.target.value)} />
            <Input type="password" placeholder="New password, again" aria-label="Confirm new password"
              autoComplete="new-password" value={pw2} onChange={e => setPw2(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter") void save(); }} />
            <Button variant="primary" size="lg" className="w-full" disabled={busy || !pw || !pw2} onClick={save}>
              {busy ? "Saving…" : "Save & sign in"}
            </Button>
          </div>
        )}

        {msg && <p role="status" className="mt-4 text-sm text-high">{msg}</p>}
      </div>
    </main>
  );
}

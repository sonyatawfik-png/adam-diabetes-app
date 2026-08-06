"use client";
/**
 * Privacy — the honest page. What's collected (almost nothing), where data
 * lives, and every control in one place: export, sign out, erase.
 * No dark patterns: erasing local data is one confirm away and clearly worded.
 */
import { PageHeader } from "@/components/app/page-header";
import { useToast } from "@/components/app/toaster";
import { Card, CardBody } from "@/components/ui/card";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase/client";
import { resetDemo } from "@/lib/store";
import { Database, Download, ShieldCheck, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function PrivacyScreen() {
  const toast = useToast();
  const router = useRouter();
  const configured = isSupabaseConfigured();
  const [confirmErase, setConfirmErase] = useState(false);

  /** Erase everything on this device (and sign out if signed in). */
  async function erase() {
    const sb = getSupabase();
    if (sb) await sb.auth.signOut();
    localStorage.clear();
    resetDemo();
    toast("Local data erased");
    router.push("/login"); router.refresh();
  }

  return (
    <div className="space-y-5">
      <PageHeader title="Privacy" sub="Your health data answers to you" />

      <Card><CardBody className="space-y-3 text-sm leading-relaxed">
        <p className="flex items-start gap-2"><ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden />
          <span><strong>Local first.</strong> Every entry is stored on this device. {configured
            ? "Sync copies it — encrypted in transit — to your own account, protected by row-level security: no other account can read a single row."
            : "This build isn't connected to any server; nothing leaves the device."}</span></p>
        <p className="flex items-start gap-2"><Database className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden />
          <span><strong>No analytics, no trackers, no ads.</strong> The app collects nothing about you.
            Feedback diagnostics are opt-in per message and shown in full before sending.</span></p>
      </CardBody></Card>

      <section>
        <h2 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wider text-mute">Your controls</h2>
        <Card>
          {configured && (
            <a href="/api/export" className="flex min-h-[52px] items-center gap-3 border-b border-hairline/5 px-5 py-3 hover:bg-overlay">
              <Download className="h-5 w-5 text-accent" aria-hidden />
              <div className="flex-1">
                <div className="text-sm font-medium">Download everything</div>
                <div className="text-xs text-mute">One JSON file — readable anywhere, yours forever.</div>
              </div>
            </a>
          )}
          <div className="px-5 py-3">
            <button onClick={() => setConfirmErase(v => !v)} className="flex w-full items-center gap-3 text-left">
              <Trash2 className="h-5 w-5 text-low" aria-hidden />
              <div className="flex-1">
                <div className="text-sm font-medium text-low">Erase local data</div>
                <div className="text-xs text-mute">Removes everything from this device.{configured ? " Synced copies remain in your account until deleted there." : ""}</div>
              </div>
            </button>
            {confirmErase && (
              <div className="mt-3 flex gap-2 animate-rise">
                <button onClick={erase} className="flex-1 rounded-xl bg-low py-2.5 text-sm font-semibold text-white">Yes, erase</button>
                <button onClick={() => setConfirmErase(false)} className="flex-1 rounded-xl bg-overlay py-2.5 text-sm font-semibold">Keep my data</button>
              </div>
            )}
          </div>
        </Card>
      </section>

      <p className="px-1 text-xs text-mute">
        Backups: {configured ? "nightly snapshots live in a private bucket only your account can read; they expire after 30 days." : "connect an account to enable off-device backups."}
      </p>
    </div>
  );
}

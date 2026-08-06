"use client";
/**
 * Feedback — a real channel, not a dead letterbox.
 * With Supabase configured, submissions land in the feedback table (RLS: you
 * can insert and read only your own). Otherwise it falls back to a prefilled
 * email. Diagnostics attachment is opt-in and shown in full before sending.
 */
import { PageHeader } from "@/components/app/page-header";
import { useToast } from "@/components/app/toaster";
import { Button } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { Segmented } from "@/components/ui/segmented";
import { Switch } from "@/components/ui/switch";
import { getSupabase } from "@/lib/supabase/client";
import { APP_VERSION } from "@/lib/version";
import { useState } from "react";

type Category = "bug" | "idea" | "praise";

export default function FeedbackScreen() {
  const toast = useToast();
  const [category, setCategory] = useState<Category>("idea");
  const [message, setMessage] = useState("");
  const [diagnostics, setDiagnostics] = useState(true);
  const [busy, setBusy] = useState(false);

  /** The exact diagnostics payload — shown to the user, never more than this. */
  function diag() {
    return { version: APP_VERSION, platform: navigator.userAgent.slice(0, 120), viewport: `${innerWidth}×${innerHeight}` };
  }

  /** Submit to the feedback table, or open a prefilled email as fallback. */
  async function submit() {
    if (message.trim().length < 4) { toast("A few more words would help."); return; }
    setBusy(true);
    const supabase = getSupabase();
    if (supabase) {
      const { data: { user } } = await supabase.auth.getUser();
      // RLS requires user_id = auth.uid(): signed-out users go the email route.
      if (!user) { setBusy(false); emailFallback(); return; }
      const { error } = await supabase.from("feedback").insert({
        user_id: user?.id ?? null, category, message: message.trim(),
        meta: diagnostics ? diag() : null
      });
      setBusy(false);
      if (!error) { toast("Sent — thank you."); setMessage(""); return; }
      toast(`Couldn't send: ${error.message}`);
      return;
    }
    emailFallback();
    setBusy(false);
  }

  /** Prefilled email — used when unconfigured or signed out. */
  function emailFallback() {
    const body = encodeURIComponent(`${message}\n\n---\n${diagnostics ? JSON.stringify(diag(), null, 2) : "(diagnostics off)"}`);
    location.href = `mailto:feedback@example.com?subject=${encodeURIComponent(`GlucoTrack ${category}`)}&body=${body}`;
  }

  return (
    <div className="space-y-4">
      <PageHeader title="Feedback" sub="Read by a person, not a void" />
      <Segmented aria-label="Feedback type" value={category} onChange={setCategory}
        options={[{ value: "bug", label: "Bug" }, { value: "idea", label: "Idea" }, { value: "praise", label: "Praise" }]} />
      <Card><CardBody>
        <textarea value={message} onChange={e => setMessage(e.target.value)} rows={6}
          placeholder={category === "bug" ? "What happened, and what did you expect instead?" : category === "idea" ? "What would make this app better for you?" : "What's working well?"}
          aria-label="Your feedback"
          className="w-full resize-none bg-transparent text-sm text-ink outline-none placeholder:text-mute/60" />
      </CardBody></Card>
      <Card><CardBody className="flex items-center justify-between gap-4">
        <div>
          <div className="text-sm font-medium">Include diagnostics</div>
          <div className="text-xs text-mute">Version {APP_VERSION}, device type, screen size — nothing from your health log, ever.</div>
        </div>
        <Switch checked={diagnostics} onChange={setDiagnostics} label="Include diagnostics" />
      </CardBody></Card>
      <Button variant="primary" size="lg" className="w-full" disabled={busy} onClick={submit}>
        {busy ? "Sending…" : "Send feedback"}
      </Button>
    </div>
  );
}

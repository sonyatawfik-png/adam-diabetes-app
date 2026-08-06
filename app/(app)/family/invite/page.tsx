"use client";
/**
 * Invite screen — email plus seven plain-language permission switches,
 * all OFF except the two most common (see glucose, emergency alerts),
 * because sharing should start small and grow with trust.
 */
import { PageHeader } from "@/components/app/page-header";
import { useToast } from "@/components/app/toaster";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PermissionSwitches } from "@/components/app/permission-switches";
import { familyFetch } from "@/lib/family/api";
import { type Permissions } from "@/lib/family/types";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function InviteScreen() {
  const toast = useToast();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [perms, setPerms] = useState<Permissions>(() => ({
    view_glucose: true, view_medications: false, view_appointments: false,
    view_reports: false, emergency_alerts: true, edit_data: false, is_admin: false
  }));


  /** Send it. The server logs the invitation and emails new addresses. */
  async function invite() {
    setBusy(true);
    try {
      const res = await familyFetch<{ emailed: boolean }>("/api/family/invite", {
        method: "POST", body: JSON.stringify({ email: email.trim(), permissions: perms })
      });
      toast(res.emailed
        ? "Invitation sent — they'll get an email."
        : "Invitation ready — it'll appear when they open the app.");
      router.push("/family");
    } catch (e) { toast((e as Error).message); }
    setBusy(false);
  }

  return (
    <div className="space-y-4">
      <PageHeader title="Invite someone" sub="They get their own login — you choose what they see" />
      <Input type="email" placeholder="their.email@example.com" aria-label="Email address"
        autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} />

      <Card>
        <PermissionSwitches perms={perms} onChange={setPerms} />
      </Card>

      <Button variant="primary" size="lg" className="w-full" disabled={busy || !email.includes("@")} onClick={invite}>
        {busy ? "Sending…" : "Send invitation"}
      </Button>
      <p className="px-1 text-xs text-mute">
        Nothing is shared until they accept — and you can change or take back any of this later, instantly.
      </p>
    </div>
  );
}

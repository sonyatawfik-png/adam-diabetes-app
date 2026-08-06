"use client";
/**
 * Permission editor — one member, seven switches, changes apply on Save
 * (one audited event, not seven), and a clearly separated revoke at the
 * bottom with a confirm step. Revoking cuts access on their very next query.
 */
import { PageHeader } from "@/components/app/page-header";
import { useToast } from "@/components/app/toaster";
import { Button } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { PermissionSwitches } from "@/components/app/permission-switches";
import { familyFetch } from "@/lib/family/api";
import { permsOf, type CircleMember, type Permissions } from "@/lib/family/types";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export default function MemberEditor() {
  const { id } = useParams<{ id: string }>();
  const toast = useToast();
  const router = useRouter();
  const [member, setMember] = useState<CircleMember | null>(null);
  const [perms, setPerms] = useState<Permissions | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmRevoke, setConfirmRevoke] = useState(false);

  useEffect(() => {
    familyFetch<{ circle: CircleMember[] }>("/api/family").then(d => {
      const m = d.circle.find(x => x.id === id) ?? null;
      setMember(m);
      if (m) setPerms(permsOf(m));
    }).catch(e => toast((e as Error).message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);


  /** One save = one audited permissions_changed event with before/after. */
  async function save() {
    if (!perms) return;
    setBusy(true);
    try {
      await familyFetch("/api/family/member", { method: "PATCH", body: JSON.stringify({ id, permissions: perms }) });
      toast("Permissions updated");
      router.push("/family");
    } catch (e) { toast((e as Error).message); }
    setBusy(false);
  }

  /** Revoke: access ends immediately; the row and history remain. */
  async function revoke() {
    setBusy(true);
    try {
      await familyFetch(`/api/family/member?id=${id}`, { method: "DELETE" });
      toast("Access removed");
      router.push("/family");
    } catch (e) { toast((e as Error).message); }
    setBusy(false);
  }

  if (!member || !perms) return <div className="space-y-3"><Skeleton className="h-8 w-52" /><Skeleton className="h-80 rounded-card" /></div>;

  return (
    <div className="space-y-4">
      <PageHeader title={member.invite_email}
        sub={member.status === "pending" ? "Hasn't accepted yet — you can still adjust or withdraw" : "Changes apply the moment you save"} />

      <Card>
        <PermissionSwitches perms={perms} onChange={p => setPerms(p)} />
      </Card>

      <Button variant="primary" size="lg" className="w-full" disabled={busy} onClick={save}>Save changes</Button>

      <Card className="ring-1 ring-low/20"><CardBody>
        {!confirmRevoke ? (
          <button onClick={() => setConfirmRevoke(true)} className="w-full text-left">
            <div className="text-sm font-medium text-low">{member.status === "pending" ? "Withdraw invitation" : "Remove access"}</div>
            <div className="text-xs text-mute">They lose all access immediately. The history stays on the record.</div>
          </button>
        ) : (
          <div className="flex gap-2 animate-rise">
            <Button variant="destructive" className="flex-1" disabled={busy} onClick={revoke}>Yes, remove</Button>
            <Button className="flex-1" onClick={() => setConfirmRevoke(false)}>Keep access</Button>
          </div>
        )}
      </CardBody></Card>
    </div>
  );
}

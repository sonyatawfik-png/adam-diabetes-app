"use client";
/**
 * Family — the management hub. Everything in one glance:
 *  • invitations waiting for ME (accept/decline)
 *  • people who share with me (tap → their view)
 *  • MY circle: active members and pending invites, tap → permission editor
 * Server-backed (not the local store): sharing state lives in the database.
 */
import { PageHeader } from "@/components/app/page-header";
import { useToast } from "@/components/app/toaster";
import { Button } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { familyFetch } from "@/lib/family/api";
import { permsSummary, type CircleMember } from "@/lib/family/types";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { cn } from "@/lib/cn";
import { ChevronRight, History, Mail, ShieldCheck, UserPlus, Users } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type Overview = { circle: CircleMember[]; invitations: CircleMember[]; sharedWithMe: CircleMember[] };

export default function FamilyScreen() {
  const toast = useToast();
  const configured = isSupabaseConfigured();
  const [data, setData] = useState<Overview | null>(null);
  const [err, setErr] = useState<string | null>(null);

  /** Load (and reload after any action) the whole sharing picture. */
  const load = useCallback(async () => {
    try { setData(await familyFetch<Overview>("/api/family")); setErr(null); }
    catch (e) { setErr((e as Error).message); }
  }, []);
  useEffect(() => { if (configured) void load(); }, [configured, load]);

  /** Accept or decline an invitation addressed to me. */
  async function respond(id: string, accept: boolean) {
    try {
      await familyFetch("/api/family/respond", { method: "POST", body: JSON.stringify({ id, accept }) });
      toast(accept ? "You're in — thank you for being there." : "Invitation declined.");
      void load();
    } catch (e) { toast((e as Error).message); }
  }

  if (!configured) {
    return (
      <div>
        <PageHeader title="Family" back={false} />
        <Card><CardBody className="text-sm text-mute">
          Family sharing needs the app connected to its database (see DEPLOYMENT.md).
          In this demo build there's no account to share from.
        </CardBody></Card>
      </div>
    );
  }

  const pendingSent = data?.circle.filter(m => m.status === "pending") ?? [];
  const active = data?.circle.filter(m => m.status === "active") ?? [];

  return (
    <div className="space-y-5">
      <PageHeader title="Family" back={false} sub="Who can see what — you decide, always"
        action={
          <Link href="/family/invite" aria-label="Invite a family member"
            className="flex h-11 w-11 items-center justify-center rounded-xl bg-accent text-[#0E1116] shadow-soft active:scale-95">
            <UserPlus className="h-5 w-5" />
          </Link>
        } />

      {err && <Card className="ring-1 ring-high/30"><CardBody className="text-sm">{err}</CardBody></Card>}
      {!data && !err && <div className="space-y-3"><Skeleton className="h-20 rounded-card" /><Skeleton className="h-20 rounded-card" /></div>}

      {/* Invitations FOR me */}
      {data && data.invitations.length > 0 && (
        <section aria-label="Invitations for you">
          <h2 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wider text-accent">Invitations for you</h2>
          {data.invitations.map(inv => (
            <Card key={inv.id} className="mb-3 ring-1 ring-accent/30 animate-rise">
              <CardBody className="space-y-3">
                <p className="text-sm">You've been invited to help look after someone's diabetes log
                  — with: <span className="font-medium">{permsSummary(inv).toLowerCase()}</span>.</p>
                <div className="flex gap-2">
                  <Button variant="primary" className="flex-1" onClick={() => respond(inv.id, true)}>Accept</Button>
                  <Button className="flex-1" onClick={() => respond(inv.id, false)}>Decline</Button>
                </div>
              </CardBody>
            </Card>
          ))}
        </section>
      )}

      {/* People who share with me */}
      {data && data.sharedWithMe.length > 0 && (
        <section aria-label="Shared with you">
          <h2 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wider text-mute">Shared with you</h2>
          <Card>
            {data.sharedWithMe.map((m, i) => (
              <Link key={m.id} href={`/family/view/${m.owner_id}`}
                className={cn("flex min-h-[56px] items-center gap-3 px-5 py-3 hover:bg-overlay", i > 0 && "hairline-t")}>
                <Users className="h-5 w-5 text-accent" aria-hidden />
                <div className="flex-1">
                  <div className="text-sm font-medium">Their diabetes log</div>
                  <div className="text-xs text-mute">{permsSummary(m)}</div>
                </div>
                <ChevronRight className="h-4 w-4 text-mute" aria-hidden />
              </Link>
            ))}
          </Card>
        </section>
      )}

      {/* MY circle */}
      {data && (
        <section aria-label="Your circle">
          <h2 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wider text-mute">Your circle</h2>
          {active.length + pendingSent.length === 0 ? (
            <Card><CardBody className="space-y-2 text-sm text-mute">
              <p className="flex items-start gap-2"><ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden />
                No one can see your data right now. Inviting someone shares only what you tick —
                and you can take it back any time, instantly.</p>
              <Link href="/family/invite" className="inline-block font-semibold text-accent">Invite someone you trust →</Link>
            </CardBody></Card>
          ) : (
            <Card>
              {[...active, ...pendingSent].map((m, i) => (
                <Link key={m.id} href={`/family/member/${m.id}`}
                  className={cn("flex min-h-[56px] items-center gap-3 px-5 py-3 hover:bg-overlay", i > 0 && "hairline-t")}>
                  {m.status === "pending"
                    ? <Mail className="h-5 w-5 shrink-0 text-high" aria-hidden />
                    : <Users className="h-5 w-5 shrink-0 text-accent" aria-hidden />}
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{m.invite_email}</div>
                    <div className="text-xs text-mute">{m.status === "pending" ? "Invited — waiting for them" : permsSummary(m)}</div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-mute" aria-hidden />
                </Link>
              ))}
            </Card>
          )}
        </section>
      )}

      <Link href="/family/audit" className="block">
        <Card className="transition-transform active:scale-[0.99]">
          <CardBody className="flex items-center gap-3">
            <History className="h-5 w-5 text-mute" aria-hidden />
            <span className="flex-1 text-sm font-medium">Sharing history — every change, on the record</span>
            <ChevronRight className="h-4 w-4 text-mute" aria-hidden />
          </CardBody>
        </Card>
      </Link>
    </div>
  );
}

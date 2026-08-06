"use client";
/**
 * Sharing history — every invitation, acceptance, permission change and
 * revocation, newest first, in sentences rather than log lines.
 */
import { PageHeader } from "@/components/app/page-header";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { familyFetch } from "@/lib/family/api";
import { PERMISSION_META, type AuditEntry, type PermissionKey } from "@/lib/family/types";
import { cn } from "@/lib/cn";
import { History, Mail, ShieldCheck, ShieldOff, UserCheck, UserX } from "lucide-react";
import { useEffect, useState } from "react";

const ICON = { invited: Mail, accepted: UserCheck, declined: UserX, permissions_changed: ShieldCheck, revoked: ShieldOff } as const;

/** One entry as a human sentence. */
function sentence(e: AuditEntry): string {
  const who = e.target_email ?? "someone";
  switch (e.action) {
    case "invited": return `${who} was invited`;
    case "accepted": return `${who} accepted the invitation`;
    case "declined": return `${who} declined the invitation`;
    case "revoked": return `${who}'s access was removed`;
    case "permissions_changed": {
      const after = (e.details as { after?: Record<string, boolean> })?.after ?? {};
      const on = Object.entries(after).filter(([, v]) => v).map(([k]) => PERMISSION_META[k as PermissionKey]?.label.toLowerCase()).filter(Boolean);
      return `${who}'s permissions changed — now: ${on.length ? on.join(", ") : "no access"}`;
    }
  }
}

export default function AuditScreen() {
  const [entries, setEntries] = useState<AuditEntry[] | null>(null);
  useEffect(() => {
    familyFetch<{ entries: AuditEntry[] }>("/api/family/audit")
      .then(d => setEntries(d.entries)).catch(() => setEntries([]));
  }, []);

  return (
    <div>
      <PageHeader title="Sharing history" sub="Every change, who made it, and when — nothing can be edited out" />
      {!entries && <Skeleton className="h-64 rounded-card" />}
      {entries && entries.length === 0 && (
        <p className="py-10 text-center text-sm text-mute">No sharing activity yet.</p>
      )}
      {entries && entries.length > 0 && (
        <Card>
          <ol>
            {entries.map((e, i) => {
              const Icon = ICON[e.action] ?? History;
              return (
                <li key={e.id} className={cn("flex items-start gap-3 px-5 py-3.5", i > 0 && "hairline-t")}>
                  <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", e.action === "revoked" ? "text-low" : "text-accent")} aria-hidden />
                  <div className="flex-1 text-sm">{sentence(e)}</div>
                  <time className="shrink-0 text-xs text-mute">
                    {new Date(e.at).toLocaleString([], { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
                  </time>
                </li>
              );
            })}
          </ol>
        </Card>
      )}
    </div>
  );
}

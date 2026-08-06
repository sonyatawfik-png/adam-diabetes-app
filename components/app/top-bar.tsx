"use client";
import { Bell } from "lucide-react";
import Link from "next/link";
import { useDB } from "@/lib/store";
import { getSyncState, subscribeSyncState, type SyncState } from "@/lib/sync/engine";
import { useSyncExternalStore } from "react";

/** Dot colour + label per sync state — glanceable, never noisy. */
const SYNC_META: Record<SyncState, { cls: string; label: string }> = {
  "local-only": { cls: "bg-mute/50",  label: "On device" },
  idle:         { cls: "bg-inrange",  label: "Synced" },
  syncing:      { cls: "bg-data animate-pulse", label: "Syncing" },
  offline:      { cls: "bg-high",     label: "Offline" },
  error:        { cls: "bg-low",      label: "Retrying" }
};

export function TopBar() {
  const db = useDB();
  const unread = db.notifs.filter(n => !n.read).length;
  // Live sync status from the engine (SSR snapshot: local-only).
  const sync = useSyncExternalStore(subscribeSyncState, getSyncState, () => "local-only" as SyncState);
  const meta = SYNC_META[sync];
  return (
    <header className="print:hidden glass hairline-b sticky top-0 z-40">
      <div className="mx-auto flex h-14 max-w-lg items-center justify-between px-4">
        <Link href="/" className="flex items-center gap-2" aria-label="GlucoTrack home">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent/15 text-accent font-bold">G</span>
          <span className="text-sm font-semibold tracking-tight">GlucoTrack&nbsp;Pro</span>
        </Link>
        <div className="flex items-center gap-1">
          <span className="mr-1 flex items-center gap-1.5 text-[11px] text-mute" aria-label={`Sync status: ${meta.label}`}>
            <span className={`h-2 w-2 rounded-full ${meta.cls}`} /> {meta.label}
          </span>
          <Link href="/notifications" aria-label={`Notifications, ${unread} unread`}
            className="relative rounded-full p-2 text-mute hover:bg-raised hover:text-ink">
            <Bell className="h-5 w-5" />
            {unread > 0 && (
              <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-low px-1 text-[10px] font-bold text-white">
                {unread}
              </span>
            )}
          </Link>
          <Link href="/profile" aria-label="Profile"
            className="ml-1 flex h-8 w-8 items-center justify-center rounded-full bg-accent/15 text-sm font-bold text-accent hover:ring-2 hover:ring-accent/40">
            A
          </Link>
        </div>
      </div>
    </header>
  );
}

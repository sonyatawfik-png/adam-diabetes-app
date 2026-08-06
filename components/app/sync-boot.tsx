"use client";
/**
 * Mounts once inside the app shell: starts the sync loop (heartbeat,
 * online/visibility listeners, initial run). Renders nothing.
 */
import { startSyncLoop } from "@/lib/sync/engine";
import { useEffect } from "react";

export function SyncBoot() {
  useEffect(() => { startSyncLoop(); }, []);
  return null;
}

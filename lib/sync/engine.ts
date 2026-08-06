"use client";
/**
 * The sync engine — the seam between local-first and Supabase.
 *
 * Design (from the architecture doc):
 *   • The store is the device's source of truth; the UI never waits on the network.
 *   • PUSH: drain the outbox — validate each row (zod), map to DB shape, upsert.
 *     RLS + the trg_lww trigger make pushes safe and idempotent server-side.
 *   • PULL: per table, fetch rows with updated_at > watermark (server clock),
 *     merge into the store via applyRemote (never re-enters the outbox),
 *     last-write-wins on client_updated_at for rows this device also touched.
 *   • Triggers: after every mutation, on regaining connectivity, on a timer,
 *     and on sign-in. All funnel through requestSync(), which coalesces.
 *   • No Supabase configured / signed out → the engine stands down silently
 *     and the app remains a fully working local tracker.
 */
import { getSupabase } from "@/lib/supabase/client";
import { applyRemote, getDB, type Collection, type DB } from "@/lib/store";
import { TABLE_FOR, applyDbRow, toDbRow } from "./mappers";
import { tableSchemas } from "@/lib/validation/schemas";

/* ── Observable status for the UI (the little dot in the top bar) ── */
export type SyncState = "local-only" | "idle" | "syncing" | "offline" | "error";
let state: SyncState = "local-only";
const subs = new Set<() => void>();
/** Subscribe to status changes (useSyncExternalStore-compatible). */
export function subscribeSyncState(cb: () => void) { subs.add(cb); return () => { subs.delete(cb); }; }
/** Current status snapshot. */
export function getSyncState(): SyncState { return state; }
function setState(s: SyncState) { if (s !== state) { state = s; subs.forEach(f => f()); } }

/* ── Coalesced trigger ── */
let running = false;
let queued = false;
let timer: ReturnType<typeof setInterval> | null = null;

/**
 * Ask for a sync "soon". Multiple callers collapse into one run; a request
 * that arrives mid-run schedules exactly one follow-up run. Safe to call
 * from anywhere, any number of times.
 */
export function requestSync(): void {
  if (typeof window === "undefined") return;
  if (running) { queued = true; return; }
  void run();
}

/** Wire the ambient triggers once per page load. Called from the app shell. */
export function startSyncLoop(): void {
  if (typeof window === "undefined" || timer) return;
  timer = setInterval(requestSync, 60_000);                 // heartbeat
  window.addEventListener("online", requestSync);           // connectivity back
  window.addEventListener("visibilitychange", () => {       // app foregrounded
    if (document.visibilityState === "visible") requestSync();
  });
  requestSync();                                            // initial
}

/* ── The run itself ── */
async function run(): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) { setState("local-only"); return; }        // demo mode
  if (!navigator.onLine) { setState("offline"); return; }   // try again on 'online'

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) { setState("local-only"); return; }            // signed out

  running = true;
  setState("syncing");
  try {
    await push(supabase, user.id);
    await pull(supabase);
    applyRemote(db => { db.sync.lastSyncAt = new Date().toISOString(); });
    setState("idle");
  } catch (e) {
    console.warn("[sync] run failed, will retry on next trigger:", e);
    setState("error");
  } finally {
    running = false;
    if (queued) { queued = false; requestSync(); }
  }
}

/**
 * PUSH: validate + upsert every outbox entry, newest state of each row.
 * Entries whose row has since vanished locally are dropped; entries that
 * fail validation are dropped with a console warning (they can never
 * succeed); network/DB failures keep the entry with tries+1 for backoff.
 */
async function push(supabase: NonNullable<ReturnType<typeof getSupabase>>, userId: string): Promise<void> {
  // Read a stable snapshot of the queue — a plain read, no persist/notify.
  const db: DB = JSON.parse(JSON.stringify(getDB()));
  if (db.outbox.length === 0) return;

  const done = new Set<string>();   // outbox ids successfully pushed or unfixable
  // Group by table so each table is one round-trip.
  const groups = new Map<Collection, { entry: (typeof db.outbox)[number]; row: Record<string, unknown> }[]>();

  for (const entry of db.outbox) {
    const local = (db[entry.collection] as any[]).find(r => r.id === entry.rowId);
    if (!local) { done.add(entry.id); continue; }           // row gone locally — nothing to push
    const mapped = toDbRow(entry.collection, local, entry.cu, userId);
    if (!mapped) { done.add(entry.id); continue; }
    // Validate against the schema twin. An invalid row would 4xx forever.
    const parsed = tableSchemas[TABLE_FOR[entry.collection]].safeParse(mapped);
    if (!parsed.success) {
      console.warn("[sync] dropping invalid row", entry.collection, entry.rowId, parsed.error.issues);
      done.add(entry.id);
      continue;
    }
    const g = groups.get(entry.collection) ?? [];
    g.push({ entry, row: mapped });
    groups.set(entry.collection, g);
  }

  const entries = Array.from(groups.entries());
  for (const [collection, items] of entries) {
    const table = TABLE_FOR[collection];
    // Upsert on primary key: insert new rows, update existing ones.
    // The server-side trg_lww trigger silently keeps newer data if this
    // device is pushing stale state — idempotent and race-free.
    const { error } = await supabase.from(table).upsert(items.map(i => i.row), { onConflict: "id" });
    if (error) {
      // Whole batch failed (network, RLS, constraint). Record the attempt.
      applyRemote(d => {
        for (const i of items) {
          const o = d.outbox.find(x => x.id === i.entry.id);
          if (o) o.tries += 1;
        }
      });
      throw error;
    }
    items.forEach(i => done.add(i.entry.id));
  }

  // Remove everything that succeeded (or was dropped as unfixable).
  applyRemote(d => { d.outbox = d.outbox.filter(o => !done.has(o.id)); });
}

/**
 * PULL: incremental, per table, ordered by server updated_at.
 * The watermark is the server's clock, so devices with skewed local clocks
 * still converge. Soft-deleted rows arrive as tombstones and are removed
 * locally by the mapper. 500-row pages; loops until a short page.
 */
async function pull(supabase: NonNullable<ReturnType<typeof getSupabase>>): Promise<void> {
  const collections = Object.keys(TABLE_FOR) as Collection[];
  for (const collection of collections) {
    const table = TABLE_FOR[collection];
    // Read current watermark — again a plain read.
    let mark = getDB().sync.watermarks[table] ?? "1970-01-01T00:00:00Z";

    for (;;) {
      const { data, error } = await supabase
        .from(table)
        .select("*")
        .gt("updated_at", mark)
        .order("updated_at", { ascending: true })
        .limit(500);
      if (error) throw error;
      if (!data || data.length === 0) break;

      applyRemote(db => {
        for (const r of data) {
          // Local-echo guard: if this exact row is still queued locally with a
          // NEWER client_updated_at, our version wins — skip the server copy.
          const pending = db.outbox.find(o => o.rowId === r.id && TABLE_FOR[o.collection] === table);
          if (pending && pending.cu > (r.client_updated_at ?? "")) continue;
          applyDbRow(db, collection, r);
        }
        db.sync.watermarks[table] = data[data.length - 1].updated_at;
      });
      mark = data[data.length - 1].updated_at;
      if (data.length < 500) break;
    }
  }
}

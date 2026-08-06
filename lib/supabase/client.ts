"use client";
/**
 * Browser Supabase client (singleton).
 *
 * Uses @supabase/ssr's createBrowserClient so the auth session lives in
 * cookies and is visible to middleware and server components — one session,
 * every layer. Returns null when the project isn't configured, which is the
 * signal every caller uses to fall back to local-only demo mode.
 */
import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null | undefined;

/** True when both public env vars are present (build-time inlined). */
export function isSupabaseConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}

/** Lazily create (once) and return the browser client, or null if unconfigured. */
export function getSupabase(): SupabaseClient | null {
  if (client !== undefined) return client;
  client = isSupabaseConfigured()
    ? createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!)
    : null;
  return client;
}

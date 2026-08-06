/**
 * Server-side Supabase clients for route handlers and server components.
 * Never import this file from client code — it touches next/headers.
 */
import { createServerClient } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

/**
 * Request-scoped client that authenticates as the *calling user* via the
 * session cookie. All queries run under RLS — the user can only ever see
 * their own rows, even if a handler has a bug. Prefer this for everything.
 */
export function createRouteClient(): SupabaseClient {
  const store = cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        // @supabase/ssr contract: read every cookie, write back rotations.
        getAll: () => store.getAll(),
        setAll: (list) => {
          try { list.forEach(({ name, value, options }) => store.set(name, value, options)); }
          catch { /* called from a Server Component render — middleware handles refresh */ }
        }
      }
    }
  );
}

/**
 * Service-role client — BYPASSES RLS. Server-only, for administrative jobs
 * (never constructed from user input, never returned to the browser).
 * Throws loudly if the key is missing rather than silently degrading.
 */
export function createAdminClient(): SupabaseClient {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set");
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
}

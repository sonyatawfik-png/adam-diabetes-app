/**
 * Route-handler wrapper: authentication + uniform error envelope.
 *
 * Usage:
 *   export const GET = withAuth(async (req, { supabase, user }) => { ... });
 *
 * Every handler gets a user-scoped (RLS-bound) client and a verified user.
 * Every failure — thrown AppError or unexpected exception — leaves as
 * { error: { code, message, details? } } with the right HTTP status, and
 * unexpected ones are logged server-side with a correlation id.
 */
import { AppError, toAppError } from "@/lib/errors";
import { createRouteClient } from "@/lib/supabase/server";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

type Ctx = { supabase: SupabaseClient; user: User };
type Handler = (req: Request, ctx: Ctx) => Promise<NextResponse | Response>;

/** JSON error envelope from an AppError. */
export function errorResponse(err: AppError): NextResponse {
  return NextResponse.json(
    { error: { code: err.code, message: err.message, details: err.details ?? undefined } },
    { status: err.status }
  );
}

/** Wraps a handler with session verification and error normalisation. */
export function withAuth(handler: Handler) {
  return async (req: Request): Promise<Response> => {
    try {
      if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
        throw new AppError("upstream_error", "Supabase is not configured on this deployment");
      }
      const supabase = createRouteClient();
      // getUser() re-validates the JWT server-side — never trust the cookie alone.
      const { data: { user }, error } = await supabase.auth.getUser();
      if (error || !user) throw new AppError("unauthorized", "Sign in to use this endpoint");
      return await handler(req, { supabase, user });
    } catch (e) {
      const err = toAppError(e);
      if (err.code === "internal" || err.code === "upstream_error") {
        // Correlation id keeps logs greppable without exposing stack traces.
        const cid = Math.random().toString(36).slice(2, 10);
        console.error(`[api:${cid}]`, e);
        return errorResponse(new AppError(err.code, `Something went wrong (ref ${cid})`));
      }
      return errorResponse(err);
    }
  };
}

/**
 * OAuth / magic-link landing point.
 * Supabase redirects here with ?code=…; we exchange it for a session cookie
 * and forward the user into the app (or wherever they were headed).
 */
import { createRouteClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next") ?? "/";

  if (code) {
    const supabase = createRouteClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}${next}`);
  }
  // Bad or expired link: back to login with a readable reason.
  return NextResponse.redirect(`${origin}/login?error=link_expired`);
}

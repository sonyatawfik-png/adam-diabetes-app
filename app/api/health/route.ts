/**
 * GET /api/health — unauthenticated liveness probe.
 * Reports whether the deployment is wired to Supabase (without touching it)
 * so uptime monitors and the client can distinguish "down" from "demo mode".
 */
import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "glucotrack",
    supabase: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL),
    time: new Date().toISOString()
  });
}

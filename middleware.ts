/**
 * Edge middleware: keeps the auth session fresh and gates the app shell.
 *
 * - Refreshes expiring JWTs on every request (the @supabase/ssr pattern),
 *   so server components always see a valid session.
 * - Redirects signed-out visitors to /login — except when Supabase isn't
 *   configured at all, in which case the app runs in local demo mode and
 *   the gate stands down.
 */
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function middleware(request: NextRequest) {
  // Unconfigured project → local-only demo. Let everything through.
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return NextResponse.next();

  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, anon, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        // Mirror rotated cookies onto both the request (for downstream
        // handlers) and the response (for the browser).
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      }
    }
  });

  // getUser() (not getSession()) — validates the JWT against the auth server.
  const { data: { user } } = await supabase.auth.getUser();

  const isPublic =
    request.nextUrl.pathname.startsWith("/login") ||
    request.nextUrl.pathname.startsWith("/auth") ||
    request.nextUrl.pathname === "/api/health";

  if (!user && !isPublic) {
    // API calls get a clean 401 envelope from withAuth, never an HTML
    // redirect — a fetch() that receives a login page is a debugging trap.
    if (request.nextUrl.pathname.startsWith("/api/")) return response;
    const redirect = request.nextUrl.clone();
    redirect.pathname = "/login";
    redirect.searchParams.set("next", request.nextUrl.pathname);
    return NextResponse.redirect(redirect);
  }
  return response;
}

export const config = {
  // Everything except static assets and images.
  // manifest.json (the real filename — the old pattern excluded a file that
  // doesn't exist, so signed-out PWA installs received a login page as their
  // manifest) + robots.txt, both fetched credential-less by the browser.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icons/|sw.js|manifest.json|robots.txt).*)"]
};

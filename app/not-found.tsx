/**
 * 404 — calm, on-brand, and pointed home. For a health app the tone matters:
 * a wrong URL is a non-event, not an error state to worry about.
 */
import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <div className="w-full max-w-xs">
        <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-accent/15 text-3xl font-bold text-accent shadow-soft">G</div>
        <h1 className="text-title">That page isn&apos;t here</h1>
        <p className="mt-2 text-sm text-mute">
          The link may be old or mistyped. Nothing is wrong with your data.
        </p>
        <Link href="/" className="mt-6 inline-block w-full rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-[#0E1116] shadow-soft">
          Back to your dashboard
        </Link>
      </div>
    </main>
  );
}

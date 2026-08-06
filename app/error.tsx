"use client";
/**
 * Route error boundary — catches render/runtime errors inside the app shell.
 * The one sentence that matters most is the reassurance: local-first means
 * a crashed screen cannot have taken the data with it.
 */
import { useEffect } from "react";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error("[glucotrack]", error); }, [error]);
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <div className="w-full max-w-xs">
        <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-high/15 text-3xl shadow-soft">🩹</div>
        <h1 className="text-title">Something went wrong on this screen</h1>
        <p className="mt-2 text-sm text-mute">
          Your data is safe — it lives on this device and in your account,
          not in this screen. Trying again usually clears it.
        </p>
        <button onClick={reset}
          className="mt-6 w-full rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-[#0E1116] shadow-soft">
          Try again
        </button>
        <a href="/" className="mt-3 block text-sm font-semibold text-accent">Back to the dashboard</a>
        {error.digest && <p className="mt-4 text-[11px] text-mute">Reference: {error.digest}</p>}
      </div>
    </main>
  );
}

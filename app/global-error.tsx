"use client";
/**
 * Last-resort boundary — replaces the root layout itself, so it must carry
 * its own <html>/<body> and inline styles (globals.css may not have loaded).
 */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: "100dvh", display: "grid", placeItems: "center",
        background: "#0E1116", color: "#E8EBEF", fontFamily: "system-ui, sans-serif", textAlign: "center", padding: 24 }}>
        <div style={{ maxWidth: 320 }}>
          <h1 style={{ fontSize: 20, margin: "0 0 8px" }}>GlucoTrack hit a snag</h1>
          <p style={{ fontSize: 14, color: "#9AA3AE", lineHeight: 1.5 }}>
            Your data is safe on this device and in your account. Reloading fixes this
            almost every time.
          </p>
          <button onClick={reset} style={{ marginTop: 20, width: "100%", padding: "12px 16px",
            borderRadius: 12, border: 0, background: "#30D5C8", color: "#0E1116", fontWeight: 600, fontSize: 14 }}>
            Reload
          </button>
          {error?.digest && <p style={{ marginTop: 14, fontSize: 11, color: "#9AA3AE" }}>Reference: {error.digest}</p>}
        </div>
      </body>
    </html>
  );
}

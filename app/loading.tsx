/** Root route-transition state — the quiet mark, never a spinner circus. */
export default function Loading() {
  return (
    <main className="flex min-h-dvh items-center justify-center" aria-busy="true" aria-label="Loading">
      <div className="flex h-16 w-16 animate-pulse items-center justify-center rounded-2xl bg-accent/15 text-3xl font-bold text-accent">G</div>
    </main>
  );
}

/**
 * Shared settings furniture — one Row and one Group, ending the copies
 * that had grown across the settings screens.
 */
export function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-6">
      <h2 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wider text-mute">{title}</h2>
      {children}
    </section>
  );
}
export function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="hairline-t flex min-h-[56px] items-center justify-between gap-4 px-5 py-3 first:border-t-0">
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium">{label}</div>
        {hint && <div className="mt-0.5 text-xs leading-snug text-mute">{hint}</div>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

"use client";
import { cn } from "@/lib/cn";
export function Segmented<T extends string>({ options, value, onChange, className, "aria-label": label }:
  { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; className?: string; "aria-label"?: string }) {
  return (
    <div role="tablist" aria-label={label} className={cn("inline-flex rounded-xl bg-overlay p-1 ring-1 ring-hairline/10", className)}>
      {options.map(o => (
        <button key={o.value} role="tab" aria-selected={value === o.value} onClick={() => onChange(o.value)}
          className={cn("min-h-[38px] rounded-lg px-4 text-sm font-medium transition-all",
            value === o.value ? "bg-raised text-ink shadow-soft" : "text-mute hover:text-ink")}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

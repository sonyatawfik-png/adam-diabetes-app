"use client";
import { cn } from "@/lib/cn";
export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}
      className={cn("relative h-7 w-12 rounded-full transition-colors", checked ? "bg-accent" : "bg-overlay ring-1 ring-hairline/15")}>
      <span className={cn("absolute top-0.5 h-6 w-6 rounded-full bg-white shadow-soft transition-transform", checked ? "translate-x-[22px]" : "translate-x-0.5")} />
    </button>
  );
}

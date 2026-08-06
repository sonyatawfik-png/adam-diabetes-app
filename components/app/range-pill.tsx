"use client";
import { cn } from "@/lib/cn";
import { classify, rangeText, type Range } from "@/lib/medical";

const styles: Record<Range, string> = {
  low: "bg-low/15 text-low ring-low/30",
  in: "bg-inrange/15 text-inrange ring-inrange/30",
  high: "bg-high/15 text-high ring-high/30"
};
export function RangePill({ mmol, low, high, className }:
  { mmol: number; low: number; high: number; className?: string }) {
  const r = classify(mmol, low, high);
  return (
    <span aria-live="polite" className={cn("inline-flex items-center rounded-full px-3 py-1 text-xs font-bold tracking-wide ring-1 transition-colors duration-200", styles[r], className)}>
      {rangeText[r]}
    </span>
  );
}

import { Card, CardBody } from "@/components/ui/card";
import { cn } from "@/lib/cn";

/**
 * StatCard — the one small-number card. Replaces the three near-identical
 * locals that had grown in Weight (Stat), Profile (Mini) and Insights (Metric).
 */
export function StatCard({ label, value, unit, caption, tone, size = "md" }: {
  label: string; value: string; unit?: string; caption?: string; tone?: string; size?: "sm" | "md";
}) {
  return (
    <Card>
      <CardBody className={size === "sm" ? "p-3" : "p-4"}>
        <div className="text-[10px] font-semibold uppercase tracking-wider text-mute">{label}</div>
        <div className={cn("tabular font-semibold leading-tight", size === "sm" ? "text-xl" : "text-2xl", tone)}>
          {value}{unit && <span className="ml-1 text-xs font-medium text-mute">{unit}</span>}
        </div>
        {caption && <div className="mt-0.5 text-[11px] text-mute">{caption}</div>}
      </CardBody>
    </Card>
  );
}

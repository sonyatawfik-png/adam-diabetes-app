import { cn } from "@/lib/cn";
export function TirBar({ below, inRange, above, className }:
  { below: number; inRange: number; above: number; className?: string }) {
  return (
    <div className={className}>
      <div className="flex h-3 w-full overflow-hidden rounded-full bg-overlay" role="img"
        aria-label={`Time in range: ${inRange} percent in range, ${below} percent below, ${above} percent above`}>
        {below > 0 && <div className="bg-low transition-all duration-500" style={{ width: `${below}%` }} />}
        <div className="bg-inrange transition-all duration-500" style={{ width: `${inRange}%` }} />
        {above > 0 && <div className="bg-high transition-all duration-500" style={{ width: `${above}%` }} />}
      </div>
      <div className="mt-1.5 flex justify-between text-[11px] font-medium text-mute tabular">
        <span className={cn(below > 0 && "text-low")}>{below}% low</span>
        <span className="text-inrange">{inRange}% in range</span>
        <span className={cn(above > 0 && "text-high")}>{above}% high</span>
      </div>
    </div>
  );
}

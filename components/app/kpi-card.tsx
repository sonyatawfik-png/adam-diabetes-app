import { Card, CardBody } from "@/components/ui/card";
import { cn } from "@/lib/cn";
import Link from "next/link";
import { ChevronRight } from "lucide-react";

export function KpiCard({ label, value, caption, href, accent, children, className }:
  { label: string; value?: string; caption?: string; href?: string; accent?: string; children?: React.ReactNode; className?: string }) {
  const inner = (
    <CardBody className="flex h-full flex-col justify-between gap-1 p-4">
      <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-mute">
        {label}
        {href && <ChevronRight className="h-3.5 w-3.5" aria-hidden />}
      </div>
      {value && <div className={cn("tabular text-2xl font-semibold leading-tight", accent)}>{value}</div>}
      {children}
      {caption && <div className="text-xs text-mute">{caption}</div>}
    </CardBody>
  );
  const card = <Card className={cn("h-full transition-transform active:scale-[0.985]", className)}>{inner}</Card>;
  return href ? <Link href={href} className="block h-full rounded-card">{card}</Link> : card;
}

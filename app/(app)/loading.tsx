import { Skeleton } from "@/components/ui/skeleton";
export default function Loading() {
  return (
    <div className="space-y-4" aria-label="Loading" role="status">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-24 w-full rounded-card" />
      <div className="grid grid-cols-2 gap-3">
        <Skeleton className="h-28 rounded-card" /><Skeleton className="h-28 rounded-card" />
      </div>
      <Skeleton className="h-56 w-full rounded-card" />
    </div>
  );
}

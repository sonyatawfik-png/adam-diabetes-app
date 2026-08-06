"use client";
import { useRouter } from "next/navigation";
import { ChevronLeft } from "lucide-react";

export function PageHeader({ title, sub, back = true, action }:
  { title: string; sub?: string; back?: boolean; action?: React.ReactNode }) {
  const router = useRouter();
  return (
    <header className="mb-5 flex items-start justify-between gap-3">
      <div className="flex items-start gap-1.5">
        {back && (
          <button onClick={() => router.back()} aria-label="Back"
            className="-ml-2 mt-0.5 rounded-full p-1.5 text-mute hover:bg-raised hover:text-ink">
            <ChevronLeft className="h-6 w-6" />
          </button>
        )}
        <div>
          <h1 className="text-title">{title}</h1>
          {sub && <p className="mt-0.5 text-sm text-mute">{sub}</p>}
        </div>
      </div>
      {action}
    </header>
  );
}

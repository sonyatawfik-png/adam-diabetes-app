"use client";
/**
 * Import history — every batch on the record: when, from what, how many
 * found / saved / skipped. Provenance also shows per-reading in the day
 * timeline; this is the batch-level ledger.
 */
import { PageHeader } from "@/components/app/page-header";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/cn";
import { useDB } from "@/lib/store";
import { Bluetooth, Camera, FileSpreadsheet, PencilLine } from "lucide-react";

const ICON = { bluetooth: Bluetooth, csv: FileSpreadsheet, photo: Camera, manual: PencilLine } as const;

export default function ImportHistory() {
  const db = useDB();
  return (
    <div>
      <PageHeader title="Import history" sub="Every import, its source, and what survived review" />
      {db.imports.length === 0 ? (
        <p className="py-10 text-center text-sm text-mute">
          No imports yet — readings typed by hand don&apos;t need one.
        </p>
      ) : (
        <Card>
          {db.imports.map((b, i) => {
            const Icon = ICON[b.kind] ?? PencilLine;
            return (
              <div key={b.id} className={cn("flex items-start gap-3 px-5 py-3.5", i > 0 && "hairline-t")}>
                <Icon className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{b.label}</div>
                  <div className="text-xs text-mute">
                    {b.found} found · <span className="font-semibold text-ink">{b.saved} saved</span>
                    {b.skippedDuplicates > 0 && ` · ${b.skippedDuplicates} duplicates skipped`}
                  </div>
                </div>
                <time className="shrink-0 text-xs text-mute">
                  {new Date(b.at).toLocaleString("en-AU", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
                </time>
              </div>
            );
          })}
        </Card>
      )}
    </div>
  );
}

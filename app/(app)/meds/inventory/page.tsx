"use client";
/**
 * Medication supply — the inventory dashboard.
 * Health overview → per-medication stock cards (bar, days left, depletion
 * date, batch/expiry/pharmacy/prescriber/cost) → one-sheet refill flow that
 * appends to refill history and restarts the computed clock.
 */
import { PageHeader } from "@/components/app/page-header";
import { useToast } from "@/components/app/toaster";
import { Button } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { StatCard } from "@/components/app/stat-card";
import { inventoryHealth, stockOf, type Stock } from "@/lib/inventory";
import { cn } from "@/lib/cn";
import { mutate, useDB, type Med } from "@/lib/store";
import { AlertTriangle, CalendarClock, CheckCircle2, PackagePlus } from "lucide-react";
import { useState } from "react";

const STATUS_META = {
  ok:      { label: "Stocked",  bar: "bg-inrange", pill: "bg-inrange/15 text-inrange" },
  low:     { label: "Low",      bar: "bg-high",    pill: "bg-high/15 text-high" },
  urgent:  { label: "Urgent",   bar: "bg-low",     pill: "bg-low/15 text-low" },
  out:     { label: "Run out",  bar: "bg-low",     pill: "bg-low/15 text-low" },
  expired: { label: "Expired",  bar: "bg-low",     pill: "bg-low/15 text-low" }
} as const;

export default function InventoryScreen() {
  const db = useDB();
  const toast = useToast();
  const { tracked, counts, nextRefill } = inventoryHealth(db);
  const [refilling, setRefilling] = useState<Med | null>(null);

  return (
    <div className="space-y-5">
      <PageHeader title="Medication supply"
        sub="Stock counts itself down from what you log — insulin is exact, tablets are estimated" />

      {/* Health overview */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard size="sm" label="Stocked" value={String(counts.ok)} tone="text-inrange" />
        <StatCard size="sm" label="Running low" value={String(counts.low)} tone={counts.low ? "text-high" : undefined} />
        <StatCard size="sm" label="Urgent" value={String(counts.urgent)} tone={counts.urgent ? "text-low" : undefined} />
        <StatCard size="sm" label="Expired" value={String(counts.expired)} tone={counts.expired ? "text-low" : undefined} />
      </div>

      {/* Next refill */}
      {nextRefill && (
        <Card className={cn(nextRefill.stock.status !== "ok" && "ring-1 ring-high/30")}>
          <CardBody className="flex items-center gap-3">
            <CalendarClock className="h-5 w-5 shrink-0 text-accent" aria-hidden />
            <div className="flex-1 text-sm">
              <span className="font-medium">Next refill: {nextRefill.med.name}</span>
              <span className="block text-xs text-mute">
                About {nextRefill.stock.daysLeft} day{nextRefill.stock.daysLeft === 1 ? "" : "s"} of supply left
                {nextRefill.stock.depletionDate && ` — runs out around ${new Date(nextRefill.stock.depletionDate).toLocaleDateString([], { day: "numeric", month: "short" })}`}
              </span>
            </div>
          </CardBody>
        </Card>
      )}

      {/* Per-medication stock */}
      <section className="space-y-3">
        {tracked.map(({ med, stock }) => (
          <MedStockCard key={med.id} med={med} stock={stock} onRefill={() => setRefilling(med)} />
        ))}
        {tracked.length === 0 && <p className="px-1 text-sm text-mute">No medications are tracking stock yet.</p>}
      </section>

      <RefillSheet med={refilling} onClose={() => setRefilling(null)}
        onDone={(name) => { setRefilling(null); toast(`${name} refilled — the clock starts fresh.`); }} />
    </div>
  );
}

/** One medication's stock card: bar, numbers, details, refill button. */
function MedStockCard({ med, stock, onRefill }: { med: Med; stock: Stock; onRefill: () => void }) {
  const meta = STATUS_META[stock.status];
  const inv = med.inventory!;
  return (
    <Card className={cn(stock.status !== "ok" && "ring-1", stock.status === "low" ? "ring-high/30" : stock.status !== "ok" ? "ring-low/30" : "")}>
      <CardBody className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-headline">{med.name} <span className="text-xs font-normal text-mute">{med.strength}</span></div>
            <div className="tabular text-sm text-mute">
              {stock.current} of {stock.startQty} {stock.unitLabel}
              {stock.daysLeft !== null && <> · about <span className="font-semibold text-ink">{stock.daysLeft} days</span> left{stock.usageIsEstimate && " (est.)"}</>}
            </div>
          </div>
          <span className={cn("rounded-full px-2.5 py-1 text-[10px] font-bold", meta.pill)}>{meta.label.toUpperCase()}</span>
        </div>

        {/* Stock bar */}
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-overlay" role="img"
          aria-label={`${med.name}: ${stock.pct}% of supply remaining`}>
          <div className={cn("h-full transition-all duration-500", meta.bar)} style={{ width: `${stock.pct}%` }} />
        </div>

        {/* Facts */}
        <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-mute">
          {stock.depletionDate && <span>Runs out ≈ {new Date(stock.depletionDate).toLocaleDateString([], { day: "numeric", month: "short" })}</span>}
          <span>Usage {stock.perDay}/{stock.unitLabel === "units" ? "day" : "day"}{stock.usageIsEstimate ? " (from schedule)" : " (from your log)"}</span>
          {inv.expiryDate && <span className={cn(stock.status === "expired" && "font-semibold text-low")}>Expires {new Date(inv.expiryDate).toLocaleDateString([], { month: "short", year: "numeric" })}</span>}
          {inv.batchNumber && <span>Batch {inv.batchNumber}</span>}
          {inv.pharmacy && <span>{inv.pharmacy}</span>}
          {inv.prescriber && <span>Prescribed by {inv.prescriber}</span>}
          {inv.costPerRefill != null && <span>${inv.costPerRefill.toFixed(2)} per refill</span>}
        </div>

        <Button size="sm" onClick={onRefill} className="w-full">
          <PackagePlus className="h-4 w-4 text-accent" /> Log a refill
        </Button>
      </CardBody>
    </Card>
  );
}

/** Refill flow: quantity prefilled from last time; cost/batch/expiry optional. */
function RefillSheet({ med, onClose, onDone }: { med: Med | null; onClose: () => void; onDone: (name: string) => void }) {
  const [qty, setQty] = useState("");
  const [cost, setCost] = useState("");
  const [batch, setBatch] = useState("");
  const [expiry, setExpiry] = useState("");
  const inv = med?.inventory;

  /** Append the refill to history and restart the computed stock clock. */
  function save() {
    if (!med || !inv) return;
    const q = parseFloat(qty) || inv.startQty;
    mutate(d => {
      const m = d.meds.find(x => x.id === med.id);
      if (!m?.inventory) return;
      const now = new Date().toISOString();
      m.inventory.refills.push({ at: now, qty: q,
        cost: parseFloat(cost) || undefined, batch: batch || undefined, expiry: expiry || undefined });
      m.inventory.startQty = q;
      m.inventory.refilledAt = now;
      if (batch) m.inventory.batchNumber = batch;
      if (expiry) m.inventory.expiryDate = new Date(expiry).toISOString();
      if (parseFloat(cost)) m.inventory.costPerRefill = parseFloat(cost);
    });
    onDone(med.name);
    setQty(""); setCost(""); setBatch(""); setExpiry("");
  }

  return (
    <Sheet open={Boolean(med)} onClose={onClose} title={med ? `Refill ${med.name}` : "Refill"}>
      {med && inv && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Input inputMode="decimal" aria-label={`Quantity in ${inv.unitLabel}`} placeholder={String(inv.startQty)}
              value={qty} onChange={e => setQty(e.target.value.replace(/[^0-9.]/g, ""))} className="tabular" />
            <span className="shrink-0 text-sm text-mute">{inv.unitLabel}</span>
          </div>
          <div className="flex gap-2">
            <Input inputMode="decimal" aria-label="Cost in dollars" placeholder={inv.costPerRefill ? `$${inv.costPerRefill.toFixed(2)}` : "Cost (optional)"}
              value={cost} onChange={e => setCost(e.target.value.replace(/[^0-9.]/g, ""))} className="tabular" />
            <Input aria-label="Batch number" placeholder="Batch (optional)" value={batch} onChange={e => setBatch(e.target.value)} />
          </div>
          <div>
            <label htmlFor="expiry" className="mb-1 block px-1 text-xs text-mute">Expiry on the box (optional)</label>
            <Input id="expiry" type="date" aria-label="Expiry date" value={expiry} onChange={e => setExpiry(e.target.value)} />
          </div>
          <Button variant="primary" size="lg" className="w-full" onClick={save}>Save refill</Button>
          <p className="flex items-start gap-1.5 text-xs text-mute">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" aria-hidden />
            Leave quantity empty to reuse last time&apos;s ({inv.startQty} {inv.unitLabel}).
          </p>
        </div>
      )}
    </Sheet>
  );
}

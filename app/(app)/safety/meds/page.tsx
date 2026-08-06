"use client";
/**
 * Medication safety — one honest page, composed entirely from existing
 * engines (schedule → time due, dose log → missed/recent, inventory →
 * stock/refills). No new arithmetic lives here; it's a view, so it can
 * never disagree with the rest of the app.
 */
import { PageHeader } from "@/components/app/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { daysOfSupply, stockOf } from "@/lib/inventory";
import { cn } from "@/lib/cn";
import { useDB } from "@/lib/store";
import Link from "next/link";

export default function MedicationSafety() {
  const db = useDB();
  const times = db.settings.notifPrefs.checkTimes;
  const today = new Date().toISOString().slice(0, 10);
  const dosesToday = db.doses.filter(d => d.takenAt.slice(0, 10) === today);
  const hour = new Date().getHours();

  return (
    <div className="space-y-5">
      <PageHeader title="Medication safety" sub="Doses, timing, supply — the whole picture, honestly labelled" />

      <Card>
        {db.meds.map((m, i) => {
          const stock = stockOf(m, db);
          const days = daysOfSupply(m, db);
          const due = m.schedule === "weekly"
            ? (m.lastTakenAt ? `weekly — next ${new Date(new Date(m.lastTakenAt).getTime() + 7 * 86400000).toLocaleDateString("en-AU", { weekday: "long" })}` : "weekly")
            : (m.schedule as string[]).map(sl => `${sl} ${times[sl as keyof typeof times] ?? ""}`).join(" · ");
          return (
            <CardBody key={m.id} className={cn(i > 0 && "hairline-t", "space-y-1")}>
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-headline">{m.name} <span className="text-xs font-normal text-mute">{m.strength}</span></span>
                <span className={cn("tabular text-sm font-semibold", stock?.status === "expired" || days <= 3 ? "text-low" : days <= 7 ? "text-high" : "text-mute")}>
                  {stock?.status === "expired" ? "expired" : `${days}d supply`}
                </span>
              </div>
              <div className="text-xs capitalize text-mute">Due: {due}</div>
              {stock && (
                <div className="text-xs text-mute">
                  {stock.current} {stock.unitLabel} on hand{stock.usageIsEstimate ? " (estimated)" : " (from your log)"}
                  {m.inventory?.refills.length ? ` · last refill ${new Date(m.inventory.refills[m.inventory.refills.length - 1].at).toLocaleDateString("en-AU", { day: "numeric", month: "short" })}` : ""}
                </div>
              )}
            </CardBody>
          );
        })}
      </Card>

      {/* Today's insulin story — logged vs expected, no judgement */}
      <Card><CardBody className="text-sm leading-relaxed">
        <div className="mb-1 text-xs font-semibold uppercase tracking-wider text-mute">Today so far</div>
        {dosesToday.length > 0
          ? <>Insulin logged today: {dosesToday.map(d => `${d.units}u ${d.brand}`).join(", ")}.</>
          : hour >= 11
            ? <>No insulin in today&apos;s log yet. If doses were taken, logging them keeps the record honest — and if one slipped, it may not be too late; your care team can say.</>
            : <>The day&apos;s just starting — doses will appear here as you log them.</>}
      </CardBody></Card>

      <Link href="/meds/inventory" className="block text-center text-sm font-semibold text-accent">
        Full supply screen & refills →
      </Link>
    </div>
  );
}

"use client";
import { PageHeader } from "@/components/app/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { cn } from "@/lib/cn";
import { useDB } from "@/lib/store";
import { Stethoscope } from "lucide-react";
import { useState } from "react";

export default function CalendarScreen() {
  const db = useDB();
  const [month, setMonth] = useState(() => { const d = new Date(); d.setDate(1); return d; });
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const firstDow = (month.getDay() + 6) % 7; // Monday-first
  const loggedDays = new Set(db.readings.map(r => r.takenAt.slice(0, 10)));
  const apptDays = new Set(db.appts.map(a => a.at.slice(0, 10)));
  const key = (d: number) => `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const todayKey = new Date().toISOString().slice(0, 10);

  return (
    <div>
      <PageHeader title="Calendar"
        sub={month.toLocaleDateString([], { month: "long", year: "numeric" })}
        action={
          <div className="flex gap-1 text-sm font-medium">
            <button className="rounded-lg px-3 py-1.5 text-mute hover:bg-raised" onClick={() => setMonth(m => new Date(m.getFullYear(), m.getMonth() - 1, 1))}>◀</button>
            <button className="rounded-lg px-3 py-1.5 text-mute hover:bg-raised" onClick={() => setMonth(m => new Date(m.getFullYear(), m.getMonth() + 1, 1))}>▶</button>
          </div>
        } />
      <Card><CardBody>
        <div className="mb-2 grid grid-cols-7 text-center text-[11px] font-semibold text-mute">
          {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => <span key={i}>{d}</span>)}
        </div>
        <div className="grid grid-cols-7 gap-1" role="grid" aria-label="Month calendar">
          {Array.from({ length: firstDow }).map((_, i) => <span key={`e${i}`} />)}
          {Array.from({ length: daysInMonth }).map((_, i) => {
            const d = i + 1; const k = key(d);
            const isToday = k === todayKey;
            return (
              <div key={d} role="gridcell"
                aria-label={`${d} ${month.toLocaleDateString([], { month: "long" })}${loggedDays.has(k) ? ", data logged" : ""}${apptDays.has(k) ? ", appointment" : ""}`}
                className={cn("relative flex aspect-square flex-col items-center justify-center rounded-xl text-sm tabular",
                  isToday && "ring-2 ring-accent font-bold")}>
                {d}
                <div className="mt-0.5 flex h-2 items-center gap-0.5">
                  {loggedDays.has(k) && <span className="h-1 w-3 rounded-full bg-accent/50" />}
                  {apptDays.has(k) && <Stethoscope className="h-3 w-3 text-data" aria-hidden />}
                </div>
              </div>
            );
          })}
        </div>
      </CardBody></Card>
      <h2 className="mb-2 mt-5 px-1 text-xs font-semibold uppercase tracking-wider text-mute">Upcoming</h2>
      <Card>
        {db.appts.map(a => (
          <div key={a.id} className="flex items-center gap-3 px-5 py-3.5">
            <Stethoscope className="h-5 w-5 text-data" aria-hidden />
            <div className="flex-1">
              <div className="text-sm font-medium">{a.doctor}</div>
              <div className="text-xs text-mute">{a.purpose}</div>
            </div>
            <span className="text-xs text-mute">{new Date(a.at).toLocaleDateString([], { day: "numeric", month: "short" })}</span>
          </div>
        ))}
      </Card>
    </div>
  );
}

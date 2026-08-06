"use client";
/**
 * Health connections — consent, conflicts, and the honest connection story.
 *
 * The status card tells the truth for the platform we're on: a native
 * wrapper (HealthKit / Health Connect) when present, otherwise the
 * file-based path that works today. Per-type switches each carry their
 * plain-language permission sentence; everything defaults OFF; conflicts
 * wait here for a human decision and nothing is ever overwritten silently.
 */
import { PageHeader } from "@/components/app/page-header";
import { useToast } from "@/components/app/toaster";
import { Button } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { bridgeStatus, parseAppleHealthXml } from "@/lib/health/bridge";
import { flushOutbound, ingestSamples, resolveConflict } from "@/lib/health/engine";
import { HEALTH_TYPES, type HealthType } from "@/lib/health/types";
import { cn } from "@/lib/cn";
import { mutate, useDB } from "@/lib/store";
import { Apple, FileUp, HeartPulse, Loader2, ShieldQuestion, Smartphone } from "lucide-react";
import { useRef, useState } from "react";

export default function HealthScreen() {
  const db = useDB();
  const toast = useToast();
  const prefs = db.healthPrefs;
  const status = bridgeStatus();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  function setType(t: HealthType, v: boolean) {
    mutate(d => { d.healthPrefs.enabled[t] = v; });
  }

  /** Apple Health export.xml → parse (consent-filtered) → conflict-safe ingest. */
  async function importAppleFile(file: File) {
    if (file.size > 250 * 1024 * 1024) { toast("That file is too large — export a shorter date range."); return; }
    setBusy(true);
    try {
      const enabled = new Set(Object.entries(prefs.enabled).filter(([, v]) => v).map(([k]) => k as HealthType));
      const samples = parseAppleHealthXml(await file.text(), enabled);
      if (samples.length === 0) { toast("No data for the types you've switched on."); setBusy(false); return; }
      const r = ingestSamples(samples);
      toast(`${r.added} added${r.conflicts ? `, ${r.conflicts} need your decision below` : ""}${r.skipped ? `, ${r.skipped} already here` : ""}.`);
    } catch { toast("That doesn't look like an Apple Health export.xml file."); }
    setBusy(false);
  }

  return (
    <div className="space-y-5">
      <PageHeader title="Health connections" sub="Your phone's health data — shared only where you say so" />

      {/* Connection status — the honest version */}
      <Card>
        <CardBody className="flex items-start gap-3 text-sm">
          {status.kind === "native"
            ? <Smartphone className="mt-0.5 h-5 w-5 shrink-0 text-inrange" aria-hidden />
            : <Apple className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden />}
          <div className="leading-relaxed">
            {status.kind === "native" ? (
              <>Connected to <span className="font-semibold">{status.platform === "healthkit" ? "Apple Health" : "Health Connect"}</span> —
                enabled types sync automatically, both ways where marked.</>
            ) : (
              <>Running as a web app, so it can&apos;t reach Apple Health or Health Connect directly —
                phones only allow installed apps to do that. What works today: import the Health
                app&apos;s export file below. Anything you log here queues up and writes across
                automatically the day a connected app version arrives.</>
            )}
          </div>
        </CardBody>
      </Card>

      {/* Master switch */}
      <Card><CardBody className="flex items-center justify-between gap-4">
        <div>
          <div className="text-sm font-semibold">Share with health services</div>
          <div className="text-xs text-mute">Master switch — off means nothing flows in either direction.</div>
        </div>
        <Switch checked={prefs.master} label="Health sharing master switch"
          onChange={v => mutate(d => { d.healthPrefs.master = v; })} />
      </CardBody></Card>

      {/* Per-type consent, each with its honest permission sentence */}
      <section className={cn(!prefs.master && "pointer-events-none opacity-40")}>
        <h2 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wider text-mute">What may be shared</h2>
        <Card>
          {(Object.entries(HEALTH_TYPES) as [HealthType, (typeof HEALTH_TYPES)[HealthType]][]).map(([t, meta], i) => (
            <div key={t} className={cn("flex items-start justify-between gap-4 px-5 py-3.5", i > 0 && "hairline-t")}>
              <div className="flex-1">
                <div className="text-sm font-medium">
                  {meta.label}
                  <span className="ml-2 rounded-full bg-overlay px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-mute">
                    {meta.direction === "both" ? "read + write" : meta.direction}
                  </span>
                </div>
                <div className="mt-0.5 text-xs leading-relaxed text-mute">{meta.explain}</div>
              </div>
              <Switch checked={Boolean(prefs.enabled[t])} label={`Share ${meta.label}`} onChange={v => setType(t, v)} />
            </div>
          ))}
        </Card>
      </section>

      {/* Conflicts — the platform proposes, the person disposes */}
      {db.healthConflicts.length > 0 && (
        <section>
          <h2 className="mb-2 flex items-center gap-1.5 px-1 text-xs font-semibold uppercase tracking-wider text-high">
            <ShieldQuestion className="h-3.5 w-3.5" aria-hidden /> Needs your decision
          </h2>
          {db.healthConflicts.map(c => (
            <Card key={c.id} className="mb-3 ring-1 ring-high/30">
              <CardBody className="space-y-3 text-sm">
                <p><span className="font-semibold">{HEALTH_TYPES[c.type].label}:</span>{" "}
                  your phone says <span className="tabular font-semibold">{c.incoming.value}{c.incoming.value2 ? `/${c.incoming.value2}` : ""} {HEALTH_TYPES[c.type].unit}</span>{" "}
                  ({new Date(c.incoming.at).toLocaleString("en-AU", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}),
                  but you logged <span className="tabular font-semibold">{c.existingValue}</span> around then ({c.existingLabel}).</p>
                <div className="grid grid-cols-3 gap-2">
                  <Button size="sm" onClick={() => resolveConflict(c.id, "keep_mine")}>Keep mine</Button>
                  <Button size="sm" onClick={() => resolveConflict(c.id, "use_incoming")}>Use phone&apos;s</Button>
                  <Button size="sm" onClick={() => resolveConflict(c.id, "keep_both")}>Keep both</Button>
                </div>
              </CardBody>
            </Card>
          ))}
        </section>
      )}

      {/* File import (the works-today path) */}
      <section className={cn(!prefs.master && "pointer-events-none opacity-40")}>
        <h2 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wider text-mute">Import from Apple Health</h2>
        <Card><CardBody className="space-y-3 text-sm">
          <p className="text-xs leading-relaxed text-mute">
            On the iPhone: Health app → your picture (top right) → <em>Export All Health Data</em> →
            share the zip to a computer, unzip it, and choose <strong>export.xml</strong> here.
            Only the types switched on above are read — the rest of the file is never looked at.
          </p>
          <input ref={fileRef} type="file" accept=".xml,text/xml" className="hidden"
            onChange={e => e.target.files?.[0] && importAppleFile(e.target.files[0])} />
          <Button variant="primary" className="w-full" disabled={busy || !prefs.master} onClick={() => fileRef.current?.click()}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileUp className="h-4 w-4" />} Choose export.xml
          </Button>
        </CardBody></Card>
      </section>

      {/* Outbound queue status */}
      {db.healthQueue.length > 0 && (
        <Card><CardBody className="flex items-center gap-3 text-sm">
          <HeartPulse className="h-5 w-5 shrink-0 text-accent" aria-hidden />
          <span className="flex-1">
            {db.healthQueue.length} update{db.healthQueue.length === 1 ? "" : "s"} queued to write to your
            phone&apos;s health app — they&apos;ll flow the moment a connected app version is installed.
          </span>
          {status.kind === "native" && (
            <Button size="sm" onClick={async () => toast(`${await flushOutbound()} written across`)}>Send now</Button>
          )}
        </CardBody></Card>
      )}
    </div>
  );
}

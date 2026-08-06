"use client";
/**
 * Import wizard — four steps, one rule: nothing reaches the record without
 * human eyes on it.
 *
 *   1 SOURCE   pick a provider from the registry (unavailable ones stay
 *              visible with the honest reason)
 *   2 ACQUIRE  per-provider UI: Bluetooth pull / CSV file / photo(+OCR)
 *   3 REVIEW   the shared verification table — every candidate editable,
 *              duplicates pre-flagged and deselected, bounds enforced
 *   4 DONE     what was saved, what was skipped, link to history
 */
import { PageHeader } from "@/components/app/page-header";
import { useToast } from "@/components/app/toaster";
import { Button } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { pullBluetoothRecords } from "@/lib/meters/bluetooth";
import { importCsv } from "@/lib/meters/csv";
import { ocrGlucoseFromImage } from "@/lib/meters/ocr";
import { PROVIDERS } from "@/lib/meters/registry";
import type { Candidate, MeterProvider, SourceKind } from "@/lib/meters/types";
import { isSupabaseConfigured, getSupabase } from "@/lib/supabase/client";
import { cn } from "@/lib/cn";
import { mutate, uid, useDB } from "@/lib/store";
import { Bluetooth, Camera, CheckCircle2, ChevronRight, FileSpreadsheet, History, Loader2 } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";

const ICON: Record<SourceKind, typeof Bluetooth> = {
  bluetooth: Bluetooth, csv: FileSpreadsheet, photo: Camera, manual: CheckCircle2
};

export default function ImportWizard() {
  const db = useDB();
  const toast = useToast();
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [provider, setProvider] = useState<MeterProvider | null>(null);
  const [busy, setBusy] = useState(false);
  const [label, setLabel] = useState("");
  const [note, setNote] = useState("");
  const [cands, setCands] = useState<Candidate[]>([]);
  const [result, setResult] = useState<{ saved: number; dups: number } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const photoRef = useRef<HTMLInputElement>(null);

  /** Duplicate = an existing reading within ±10 min and ±0.3 mmol/L. */
  function markDuplicates(list: Candidate[]): Candidate[] {
    return list.map(c => {
      const t = new Date(c.takenAt).getTime();
      const dup = db.readings.some(r =>
        Math.abs(new Date(r.takenAt).getTime() - t) < 10 * 60_000 && Math.abs(r.mmol - c.mmol) <= 0.3);
      return { ...c, duplicate: dup, selected: dup ? false : c.selected };
    });
  }

  function toReview(list: Candidate[], sourceLabel: string, detectNote = "") {
    setCands(markDuplicates(list));
    setLabel(sourceLabel);
    setNote(detectNote);
    setStep(3);
  }

  /* ── acquisition per provider ─────────────────────────────────────── */
  async function runBluetooth() {
    setBusy(true);
    try {
      const { device, candidates } = await pullBluetoothRecords();
      if (candidates.length === 0) toast("Connected, but the meter had no stored readings.");
      else toReview(candidates, device);
    } catch (e) {
      toast((e as Error)?.name === "NotFoundError" ? "No meter chosen — that's fine."
        : "Couldn't reach the meter — make sure it's awake and close by.");
    }
    setBusy(false);
  }

  async function runCsv(file: File) {
    setBusy(true);
    const { candidates, note: n } = importCsv(await file.text());
    setBusy(false);
    if (candidates.length === 0) { toast(n); return; }
    toReview(candidates, file.name, n);
  }

  async function runPhoto(file: File) {
    setBusy(true);
    const { suggestion, note: n } = await ocrGlucoseFromImage(file);
    setBusy(false);
    toReview([{
      key: "photo-0", mmol: suggestion ?? 0, takenAt: new Date().toISOString(),
      raw: n, selected: suggestion !== null
    }], "Photo of meter", n);
  }

  /* ── the save: verified candidates become readings, batch becomes history ── */
  function save() {
    const chosen = cands.filter(c => c.selected && c.mmol >= 1.1 && c.mmol <= 33.3);
    const dups = cands.filter(c => c.duplicate && !c.selected).length;
    const batchId = uid();
    mutate(d => {
      for (const c of chosen) {
        d.readings.push({
          id: uid(), takenAt: c.takenAt, mmol: c.mmol, context: c.context ?? "other",
          source: provider!.kind === "photo" ? "meter" : provider!.kind === "csv" ? "meter" : "meter",
          sourceLabel: label, importBatchId: batchId
        });
      }
      d.imports.unshift({
        id: batchId, at: new Date().toISOString(), kind: provider!.kind,
        label, found: cands.length, saved: chosen.length, skippedDuplicates: dups
      });
    });
    // Mirror the batch record server-side (best effort — history works local-only).
    if (isSupabaseConfigured()) {
      const sb = getSupabase();
      sb?.auth.getUser().then(({ data }) => {
        if (data.user) void sb.from("glucose_import_batches").insert({
          id: batchId, user_id: data.user.id, kind: provider!.kind, label,
          found: cands.length, saved: chosen.length, skipped_duplicates: dups
        });
      });
    }
    setResult({ saved: chosen.length, dups });
    setStep(4);
  }

  /* ── render ───────────────────────────────────────────────────────── */
  return (
    <div className="space-y-4">
      <PageHeader title="Import readings" sub={`Step ${step} of 4 — nothing is saved without your say-so`} />

      {step === 1 && (
        <>
          {PROVIDERS.map(p => {
            const ok = p.available();
            const Icon = ICON[p.kind];
            return (
              <Card key={p.id} className={cn("mb-3", !ok && "opacity-70")}>
                <button className="w-full text-left" disabled={!ok}
                  onClick={() => { setProvider(p); setStep(2); }}>
                  <CardBody className="flex items-start gap-3">
                    <Icon className={cn("mt-0.5 h-5 w-5 shrink-0", ok ? "text-accent" : "text-mute")} aria-hidden />
                    <div className="flex-1">
                      <div className="text-sm font-semibold">{p.name}</div>
                      <div className="text-xs leading-relaxed text-mute">{ok ? p.description : p.unavailableReason}</div>
                    </div>
                    {ok && <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-mute" aria-hidden />}
                  </CardBody>
                </button>
              </Card>
            );
          })}
          <p className="px-1 text-xs text-mute">
            Typing readings in yourself stays exactly as it was — the big teal + button. Importing just saves the typing.
          </p>
          <Link href="/import/history" className="block">
            <Card><CardBody className="flex items-center gap-3">
              <History className="h-5 w-5 text-mute" aria-hidden />
              <span className="flex-1 text-sm font-medium">Import history</span>
              <ChevronRight className="h-4 w-4 text-mute" aria-hidden />
            </CardBody></Card>
          </Link>
        </>
      )}

      {step === 2 && provider && (
        <Card><CardBody className="space-y-4 text-sm">
          {provider.kind === "bluetooth" && (
            <>
              <p>Wake the meter and keep it next to the phone. Your browser will show a chooser —
                pick the meter from the list. This works with any meter speaking the standard
                Bluetooth glucose profile, whatever the brand.</p>
              <Button variant="primary" size="lg" className="w-full" disabled={busy} onClick={runBluetooth}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Bluetooth className="h-4 w-4" />} Connect & pull readings
              </Button>
            </>
          )}
          {provider.kind === "csv" && (
            <>
              <p>Export a CSV from your meter&apos;s software (any brand) and pick the file. Columns
                are detected automatically — you&apos;ll see exactly what was found before anything saves.</p>
              <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden"
                onChange={e => e.target.files?.[0] && runCsv(e.target.files[0])} />
              <Button variant="primary" size="lg" className="w-full" disabled={busy} onClick={() => fileRef.current?.click()}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSpreadsheet className="h-4 w-4" />} Choose CSV file
              </Button>
            </>
          )}
          {provider.kind === "photo" && (
            <>
              <p>Take a clear photo of the meter&apos;s screen. The app will suggest the number it
                reads — <strong>you confirm it</strong>; a photo never saves by itself.</p>
              <input ref={photoRef} type="file" accept="image/*" capture="environment" className="hidden"
                onChange={e => e.target.files?.[0] && runPhoto(e.target.files[0])} />
              <Button variant="primary" size="lg" className="w-full" disabled={busy} onClick={() => photoRef.current?.click()}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />} Take / choose photo
              </Button>
              {busy && <p className="text-xs text-mute">Reading the photo — a few seconds…</p>}
            </>
          )}
          <Button className="w-full" onClick={() => setStep(1)}>Back</Button>
        </CardBody></Card>
      )}

      {step === 3 && (
        <>
          {note && <Card><CardBody className="text-xs text-mute">{note}</CardBody></Card>}
          <Card>
            {cands.map((c, i) => (
              <div key={c.key} className={cn("flex items-center gap-3 px-4 py-3", i > 0 && "hairline-t", !c.selected && "opacity-50")}>
                <input type="checkbox" checked={c.selected} aria-label={`Include reading ${c.mmol}`}
                  onChange={e => setCands(cs => cs.map(x => x.key === c.key ? { ...x, selected: e.target.checked } : x))}
                  className="h-5 w-5 accent-[#30D5C8]" />
                <Input inputMode="decimal" aria-label="Glucose value in mmol/L"
                  value={c.mmol ? String(c.mmol) : ""}
                  onChange={e => { const v = parseFloat(e.target.value); setCands(cs => cs.map(x => x.key === c.key ? { ...x, mmol: Number.isNaN(v) ? 0 : v } : x)); }}
                  className="tabular w-20 shrink-0 text-center" />
                <div className="min-w-0 flex-1">
                  <div className="text-xs text-mute">
                    {new Date(c.takenAt).toLocaleString("en-AU", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
                  </div>
                  {c.duplicate && <div className="text-[11px] font-semibold text-high">Looks already logged — unticked for you</div>}
                  {c.raw && !c.duplicate && <div className="truncate text-[11px] text-mute">{c.raw}</div>}
                </div>
                <span className={cn("shrink-0 text-[10px] font-bold",
                  c.mmol >= 1.1 && c.mmol <= 33.3 ? "text-mute" : "text-low")}>
                  {c.mmol >= 1.1 && c.mmol <= 33.3 ? "mmol/L" : "check"}
                </span>
              </div>
            ))}
          </Card>
          <Button variant="primary" size="lg" className="w-full"
            disabled={!cands.some(c => c.selected && c.mmol >= 1.1 && c.mmol <= 33.3)} onClick={save}>
            Save {cands.filter(c => c.selected && c.mmol >= 1.1 && c.mmol <= 33.3).length} reading{cands.filter(c => c.selected).length === 1 ? "" : "s"}
          </Button>
          <Button className="w-full" onClick={() => setStep(1)}>Start over</Button>
        </>
      )}

      {step === 4 && result && (
        <Card className="ring-1 ring-accent/25"><CardBody className="space-y-3 text-center">
          <CheckCircle2 className="mx-auto h-10 w-10 text-inrange" aria-hidden />
          <p className="text-headline">{result.saved} reading{result.saved === 1 ? "" : "s"} saved</p>
          <p className="text-sm text-mute">
            {result.dups > 0 && `${result.dups} skipped as already logged. `}
            Each one is marked with where it came from, and the import is on the record.
          </p>
          <div className="flex gap-2">
            <Link href="/graphs" className="flex-1"><Button className="w-full">See charts</Button></Link>
            <Link href="/import/history" className="flex-1"><Button className="w-full">History</Button></Link>
          </div>
        </CardBody></Card>
      )}
    </div>
  );
}

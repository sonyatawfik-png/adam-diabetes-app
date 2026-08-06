"use client";
/**
 * ReportShell — the paper every report is printed on.
 *
 * Always light (it is a document, not a screen), A4-proportioned, with a
 * clinical header (patient, window, prepared date), the shared action bar
 * (Print / Save as PDF / Share / Email), and the patient-generated-data
 * disclaimer in the footer. Individual reports only supply sections.
 */
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/app/toaster";
import { mutate, useDB } from "@/lib/store";
import { CoverPage, ExecutiveSummary, NotesBlock, Section, auDateLong } from "@/components/reports/blocks";
import { ChevronLeft, FileDown, Mail, Printer, Share2 } from "lucide-react";
import { useRouter } from "next/navigation";

export function ReportShell({ title, windowLabel, summaryText, audience, executive, reportKey, children }: {
  title: string;
  /** Human date range, e.g. "1 – 14 August 2026". */
  windowLabel: string;
  /** Plain-text digest used by Share and Email — kept in sync by the caller. */
  summaryText: string;
  /** Who this report is prepared for — printed on the cover. */
  audience: string;
  /** The paragraph a busy clinician reads first. */
  executive: string;
  /** Persists the patient's own note per report type. */
  reportKey: string;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const toast = useToast();
  const db = useDB();
  const s = db.settings;

  /**
   * Print — the PDF path. The document title becomes the default PDF
   * filename ("GlucoTrack-GP-Summary-05-08-2026.pdf"), restored afterwards.
   */
  function print() {
    const prev = document.title;
    document.title = `GlucoTrack-${title.replace(/\s+/g, "-")}-${new Date().toLocaleDateString("en-AU").replace(/\//g, "-")}`;
    window.print();
    setTimeout(() => { document.title = prev; }, 500);
  }

  /** Native share sheet where available; clipboard everywhere else. */
  async function share() {
    const payload = { title: `GlucoTrack — ${title}`, text: summaryText };
    try {
      if (navigator.share) { await navigator.share(payload); return; }
      await navigator.clipboard.writeText(summaryText);
      toast("Summary copied — paste it anywhere");
    } catch { /* user dismissed the sheet — nothing to do */ }
  }

  /** Opens the mail client with the digest prefilled; attach the PDF after printing. */
  function email() {
    const subject = encodeURIComponent(`GlucoTrack — ${title} (${db.settings.name})`);
    const body = encodeURIComponent(`${summaryText}\n\n(Full report attached as PDF — print → Save as PDF.)`);
    window.location.href = `mailto:?subject=${subject}&body=${body}`;
  }

  return (
    <div className="pb-10">
      {/* Action bar — screen only */}
      <div className="no-print mb-4 flex flex-wrap items-center gap-2">
        <Button variant="ghost" onClick={() => router.back()}><ChevronLeft className="h-4 w-4" /> Reports</Button>
        <div className="ml-auto flex gap-2">
          <Button size="sm" onClick={share}><Share2 className="h-4 w-4" /> Share</Button>
          <Button size="sm" onClick={email}><Mail className="h-4 w-4" /> Email</Button>
          <Button size="sm" onClick={print}><FileDown className="h-4 w-4" /> PDF</Button>
          <Button variant="primary" size="sm" onClick={print}><Printer className="h-4 w-4" /> Print</Button>
        </div>
      </div>

      {/* The paper — A4, cover first, then the body */}
      <article className="print-page mx-auto max-w-[680px] rounded-lg bg-white p-8 text-[#111418] shadow-softlg">
        <CoverPage title={title} audience={audience} period={windowLabel}
          patient={{
            name: s.name,
            diabetes: "Type 2 diabetes mellitus — insulin + GLP-1 therapy",
            targets: `${s.targetLow.toFixed(1)} – ${s.targetHigh.toFixed(1)} mmol/L (agreed with care team)`,
            team: s.careTeam.map(d => `${d.name} (${d.role})`).join(" · ") || "—"
          }} />
        <header className="mb-6 border-b border-black/10 pb-4">
          <div className="flex items-baseline justify-between gap-4">
            <h1 className="text-xl font-bold tracking-tight">{title}</h1>
            <span className="text-xs font-semibold uppercase tracking-wider text-black/40">GlucoTrack Pro</span>
          </div>
          <p className="mt-1 text-sm text-black/60">
            {s.name} · {windowLabel} · prepared {auDateLong(new Date())}
          </p>
        </header>
        <ExecutiveSummary text={executive} />
        {children}
        <Section title="Notes">
          <NotesBlock patientNote={db.reportNotes[reportKey] ?? ""}
            onPatientNote={v => mutate(d => { d.reportNotes[reportKey] = v; })} />
        </Section>
        <footer className="mt-8 border-t border-black/10 pt-3 text-[11px] leading-snug text-black/40">
          Patient-generated data from personal tracking software — not a clinical record and not
          medical advice. Estimates (GMI, estimated HbA1c) are calculations, not laboratory results.
          Treatment decisions belong to the patient and their care team.
        </footer>
      </article>
    </div>
  );
}

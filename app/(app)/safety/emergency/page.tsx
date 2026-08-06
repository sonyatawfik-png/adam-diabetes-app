"use client";
/**
 * Emergency information — designed for someone who is NOT Adam.
 * Rules of this screen: huge tap targets in thumb reach (one-handed),
 * plain words, high contrast regardless of theme, zero navigation
 * required, fully offline. A stressed stranger should succeed in
 * seconds, with a screen reader, or with one hand.
 */
import { useDB } from "@/lib/store";
import { ChevronLeft, Phone } from "lucide-react";
import Link from "next/link";

export default function EmergencyScreen() {
  const db = useDB();
  const p = db.safetyPlan;
  const s = db.settings;
  const gp = s.careTeam.find(c => /gp/i.test(c.role)) ?? s.careTeam[0];
  const contact = s.emergencyContacts[0];

  return (
    // Deliberately forced light/high-contrast: paramedic in sunlight, dark theme irrelevant.
    <div className="-mx-4 -mt-5 min-h-dvh bg-white px-5 pb-10 pt-4 text-[#111]">
      <Link href="/safety" className="inline-flex items-center gap-1 text-sm font-semibold text-[#0FA396]">
        <ChevronLeft className="h-4 w-4" aria-hidden /> Back
      </Link>

      <h1 className="mt-3 text-3xl font-extrabold tracking-tight">
        {s.name} has diabetes<span className="text-[#0FA396]">.</span>
      </h1>
      <p className="mt-1 text-base leading-relaxed">
        He uses <strong>insulin</strong> — if he seems confused, shaky or drowsy,
        it may be <strong>low blood sugar</strong>.
      </p>

      {/* Adam's own instructions, verbatim and first */}
      <div className="mt-4 rounded-2xl border-2 border-[#0FA396] bg-[#0FA396]/5 p-4 text-base font-medium leading-relaxed">
        {p.instructions}
      </div>

      {/* Call buttons — the whole point, in thumb reach, enormous */}
      <div className="mt-5 space-y-3" role="group" aria-label="Emergency phone numbers">
        {contact && (
          <CallButton href={contact.phone} label={`Call ${contact.name}`} sub={`${contact.relation} — emergency contact`} primary />
        )}
        {gp && <CallButton href={gp.phone} label={`Call ${gp.name}`} sub={gp.role} />}
        <CallButton href={p.hospital.phone} label={`Call ${p.hospital.name}`} sub="Preferred hospital" />
      </div>

      <p className="mt-4 rounded-xl bg-[#111] p-4 text-center text-lg font-bold text-white">
        Unconscious or not improving? Call <a href="tel:000" className="underline">000</a> now.
      </p>

      {/* What a responder needs to read */}
      <section className="mt-6 space-y-4" aria-label="Medical information">
        <InfoBlock title="Allergies" body={p.allergies || "None known"} highlight={p.allergies.toLowerCase() !== "none known" && p.allergies !== ""} />
        <InfoBlock title="Current medications"
          body={db.meds.map(m => `${m.name} ${m.strength}${m.isInsulin ? " (INSULIN)" : ""}`).join(" · ")} />
        <InfoBlock title="Medical conditions" body={p.conditions} />
        {p.bloodType && <InfoBlock title="Blood type" body={p.bloodType} />}
        <InfoBlock title="Support person" body={p.supportPerson} />
      </section>

      <p className="mt-6 text-center text-xs text-[#666]">
        This page works without internet. GlucoTrack supports self-management — in an emergency,
        local emergency services always come first.
      </p>
    </div>
  );
}

/** A phone button a shaking hand can hit: full width, 72px tall, labelled. */
function CallButton({ href, label, sub, primary }: { href: string; label: string; sub: string; primary?: boolean }) {
  return (
    <a href={`tel:${href.replace(/\s/g, "")}`}
      aria-label={`${label}, ${sub}, ${href}`}
      className={`flex min-h-[72px] items-center gap-4 rounded-2xl px-5 shadow-lg transition-transform active:scale-[0.98] ${
        primary ? "bg-[#0FA396] text-white" : "bg-[#111] text-white"}`}>
      <Phone className="h-7 w-7 shrink-0" aria-hidden />
      <span className="flex-1 py-3">
        <span className="block text-lg font-bold leading-tight">{label}</span>
        <span className={`block text-sm ${primary ? "text-white/85" : "text-white/70"}`}>{sub} · {href}</span>
      </span>
    </a>
  );
}

function InfoBlock({ title, body, highlight }: { title: string; body: string; highlight?: boolean }) {
  return (
    <div className={`rounded-xl border p-4 ${highlight ? "border-[#E5484D] bg-[#E5484D]/5" : "border-[#ddd]"}`}>
      <h2 className={`text-xs font-bold uppercase tracking-wider ${highlight ? "text-[#E5484D]" : "text-[#888]"}`}>{title}</h2>
      <p className="mt-1 text-base font-medium leading-relaxed">{body || "—"}</p>
    </div>
  );
}

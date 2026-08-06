"use client";
/**
 * PolishBoot — the finishing-touches runtime, one mount in the app shell:
 *  • Accessibility: applies .large-text / .cb root classes from settings.
 *  • Achievements: detects newly earned ones → toast + confetti, once ever.
 *  • What's New: shows release notes once per version upgrade.
 *  • Service worker: registers for offline caching + notifications.
 */
import { ACHIEVEMENTS } from "@/lib/achievements";
import { celebrate } from "@/components/app/confetti";
import { useToast } from "@/components/app/toaster";
import { Sheet } from "@/components/ui/sheet";
import { APP_VERSION, CHANGELOG } from "@/lib/version";
import { mutate, useDB } from "@/lib/store";
import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";

export function PolishBoot() {
  const db = useDB();
  const toast = useToast();
  const [whatsNew, setWhatsNew] = useState(false);

  /* Accessibility classes — reapplied whenever settings change. */
  useEffect(() => {
    document.documentElement.classList.toggle("large-text", db.settings.a11y.largeText);
    document.documentElement.classList.toggle("cb", db.settings.a11y.colorBlind);
    document.documentElement.classList.toggle("hc", Boolean(db.settings.a11y.highContrast));
  }, [db.settings.a11y.largeText, db.settings.a11y.colorBlind, db.settings.a11y.highContrast]);

  /* Achievement detection — congratulate exactly once per achievement. */
  useEffect(() => {
    const fresh = ACHIEVEMENTS.filter(a => a.earned(db) && !db.achievementsSeen.includes(a.id));
    if (!fresh.length) return;
    const t = setTimeout(() => {
      mutate(d => { fresh.forEach(a => { if (!d.achievementsSeen.includes(a.id)) d.achievementsSeen.push(a.id); }); });
      celebrate();
      toast(`${fresh[0].icon} Achievement: ${fresh[0].title}`);
    }, 600);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db]);

  /* What's New — once per version bump. */
  useEffect(() => {
    if (db.lastSeenVersion !== APP_VERSION) setWhatsNew(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  function dismissWhatsNew() {
    setWhatsNew(false);
    mutate(d => { d.lastSeenVersion = APP_VERSION; });
  }

  /* Service worker — offline shell + push receiver. */
  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);

  const current = CHANGELOG[0];
  return (
    <Sheet open={whatsNew} onClose={dismissWhatsNew} title={`What's new in ${APP_VERSION}`}>
      <div className="space-y-3">
        <p className="flex items-center gap-2 text-headline text-accent"><Sparkles className="h-5 w-5" /> {current.title}</p>
        <ul className="space-y-2 text-sm text-mute">
          {current.notes.map(n => <li key={n} className="flex gap-2"><span className="text-accent">•</span>{n}</li>)}
        </ul>
        <button onClick={dismissWhatsNew}
          className="mt-2 w-full rounded-2xl bg-accent py-3.5 font-semibold text-[#0E1116] transition-transform active:scale-[0.98]">
          Nice
        </button>
      </div>
    </Sheet>
  );
}

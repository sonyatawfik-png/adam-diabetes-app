"use client";
import { cn } from "@/lib/cn";
import { X } from "lucide-react";
import { useEffect, useRef } from "react";

export function Sheet({ open, onClose, title, children }:
  { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const restoreRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!open) return;
    // Focus management: remember the opener, move focus into the dialog,
    // give it back on close — screen readers and keyboards stay oriented.
    restoreRef.current = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      restoreRef.current?.focus?.();
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-black/50 animate-fade-in" onClick={onClose} />
      <div className={cn("glass absolute inset-x-0 bottom-0 max-h-[88vh] overflow-y-auto rounded-t-sheet p-5 pb-8 shadow-softlg animate-sheet-up",
        "sm:inset-auto sm:left-1/2 sm:top-1/2 sm:w-[440px] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-sheet")}>
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-mute/30 sm:hidden" />
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-headline">{title}</h2>
          <button ref={closeRef} onClick={onClose} aria-label="Close" className="rounded-full p-2 text-mute hover:bg-raised hover:text-ink">
            <X className="h-5 w-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

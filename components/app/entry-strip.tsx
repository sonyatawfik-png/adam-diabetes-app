"use client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** Docked one-line logging strip — weight, BP, etc. log in one number and one tap. */
export function EntryStrip({ children, onSave, saveLabel = "Save", disabled }:
  { children: React.ReactNode; onSave: () => void; saveLabel?: string; disabled?: boolean }) {
  return (
    <div className="glass hairline-t fixed inset-x-0 bottom-16 z-30 p-3">
      <div className="mx-auto flex max-w-lg items-center gap-2">
        {children}
        <Button variant="primary" onClick={onSave} disabled={disabled} className="shrink-0">{saveLabel}</Button>
      </div>
    </div>
  );
}
export { Input as StripInput };

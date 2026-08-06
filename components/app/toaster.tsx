"use client";
import { createContext, useCallback, useContext, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { tap } from "@/lib/haptics";

type Toast = { id: number; text: string };
const ToastCtx = createContext<(text: string) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function Toaster({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((text: string) => {
    tap();                                   // every confirmation gets a light tick
    const id = Date.now();
    setToasts(t => [...t, { id, text }]);
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 2600);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex flex-col items-center gap-2 px-4">
        {toasts.map(t => (
          <div key={t.id} className="glass animate-pop flex items-center gap-2 rounded-full px-4 py-2.5 shadow-softlg ring-1 ring-accent/30">
            <CheckCircle2 className="h-4 w-4 text-accent" aria-hidden />
            <span className="text-sm font-medium">{t.text}</span>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

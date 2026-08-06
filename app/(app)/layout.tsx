import { BottomNav } from "@/components/app/bottom-nav";
import { TopBar } from "@/components/app/top-bar";
import { SyncBoot } from "@/components/app/sync-boot";
import { AlertsBoot } from "@/components/app/alerts-boot";
import { RemindersBoot } from "@/components/app/reminders-boot";
import { PolishBoot } from "@/components/app/polish-boot";
import { ConfettiHost } from "@/components/app/confetti";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-accent focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[#0E1116]">
        Skip to content
      </a>
      <SyncBoot />
      <AlertsBoot />
      <RemindersBoot />
      <PolishBoot />
      <ConfettiHost />
      <TopBar />
      <main id="main" className="mx-auto max-w-lg px-4 pb-28 pt-5 sm:max-w-xl">{children}</main>
      <BottomNav />
    </div>
  );
}

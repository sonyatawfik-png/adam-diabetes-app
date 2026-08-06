"use client";
/**
 * Route template — remounts on navigation, giving every screen the same
 * gentle rise-in. One orchestrated moment instead of scattered effects;
 * killed globally by prefers-reduced-motion.
 */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="page-enter">{children}</div>;
}

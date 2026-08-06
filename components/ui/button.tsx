"use client";
import { cn } from "@/lib/cn";
import { forwardRef } from "react";

type Variant = "primary" | "secondary" | "ghost" | "destructive";
type Size = "sm" | "md" | "lg" | "icon";
const variants: Record<Variant, string> = {
  primary: "bg-accent text-base font-semibold shadow-soft hover:brightness-110 active:scale-[0.98] dark:text-[#0E1116]",
  secondary: "bg-raised text-ink ring-1 ring-hairline/10 hover:bg-overlay active:scale-[0.98]",
  ghost: "text-mute hover:text-ink hover:bg-raised",
  destructive: "text-low ring-1 ring-low/40 hover:bg-low hover:text-white active:scale-[0.98]"
};
const sizes: Record<Size, string> = {
  sm: "h-9 px-3 text-sm rounded-xl",
  md: "h-11 px-5 text-sm rounded-xl",
  lg: "h-13 min-h-[52px] px-6 text-base rounded-2xl",
  icon: "h-11 w-11 rounded-xl"
};
export const Button = forwardRef<HTMLButtonElement, React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }>(
  function Button({ className, variant = "secondary", size = "md", ...props }, ref) {
    return (
      <button ref={ref} className={cn("inline-flex items-center justify-center gap-2 whitespace-nowrap transition-all duration-150 disabled:opacity-40 disabled:pointer-events-none", variants[variant], sizes[size], className)} {...props} />
    );
  }
);

"use client";
import { cn } from "@/lib/cn";
import { forwardRef } from "react";
export const Input = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className, ...props }, ref) {
    return (
      <input ref={ref} className={cn("h-12 w-full rounded-xl bg-overlay px-4 text-base text-ink placeholder:text-mute/60 ring-1 ring-hairline/10 focus:ring-2 focus:ring-accent outline-none transition-shadow", className)} {...props} />
    );
  }
);

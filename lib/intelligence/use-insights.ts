"use client";
/**
 * useInsights — the "automatic" in automatic intelligence.
 * Re-evaluates the rules engine whenever the store changes (useDB already
 * subscribes), memoised so an unchanged store costs nothing.
 */
import { useMemo } from "react";
import { useDB } from "@/lib/store";
import { evaluate, type Insight } from "./alerts";

/** All current insights, freshly ranked, recomputed on every data change. */
export function useInsights(): Insight[] {
  const db = useDB();
  return useMemo(() => evaluate(db), [db]);
}

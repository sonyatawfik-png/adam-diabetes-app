/**
 * Best-effort rate limiting — a sliding window in module memory.
 *
 * Honest scope: on serverless, each warm instance keeps its own counters, so
 * a determined attacker across many cold starts can exceed the nominal rate.
 * That's fine for what this is: a brake on tight loops, stuck clients and
 * casual abuse — the burst patterns that actually occur. Anything that must
 * hold under adversarial load (invitation emails) ALSO gets a durable,
 * database-backed cap at the call site.
 */
import { AppError } from "@/lib/errors";

const windows = new Map<string, number[]>();

/** Throw 429 if `key` has exceeded `max` hits in the trailing `windowMs`. */
export function rateLimit(key: string, max: number, windowMs: number, what = "This action"): void {
  const now = Date.now();
  const hits = (windows.get(key) ?? []).filter(t => now - t < windowMs);
  if (hits.length >= max) {
    throw new AppError("rate_limited", `${what} is being asked for a little too quickly — give it a minute and try again.`);
  }
  hits.push(now);
  windows.set(key, hits);
  if (windows.size > 10_000) windows.clear();     // memory ceiling, crude and sufficient
}

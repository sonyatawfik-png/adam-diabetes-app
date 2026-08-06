/**
 * One error vocabulary for the whole backend surface.
 * API routes, the sync engine, and edge helpers all speak AppError, so the
 * client can branch on `code` instead of parsing prose.
 */
export type ErrorCode =
  | "unauthorized"      // no/invalid session
  | "forbidden"         // valid session, not your resource (RLS says no)
  | "validation_failed" // zod or CHECK rejected the payload
  | "conflict"          // stale write lost last-write-wins
  | "not_found"
  | "rate_limited"
  | "upstream_error"    // Supabase/postgres/network fault
  | "internal";

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  /** Machine-readable extras, safe to show the client (no secrets, no SQL). */
  readonly details?: unknown;

  constructor(code: ErrorCode, message: string, status?: number, details?: unknown) {
    super(message);
    this.code = code;
    this.details = details;
    // Sensible HTTP default per code; can be overridden.
    this.status = status ?? { unauthorized: 401, forbidden: 403, validation_failed: 422,
      conflict: 409, not_found: 404, rate_limited: 429, upstream_error: 502, internal: 500 }[code];
  }
}

/** Normalise anything thrown into an AppError without leaking internals. */
export function toAppError(e: unknown): AppError {
  if (e instanceof AppError) return e;
  if (e instanceof Error) return new AppError("internal", e.message);
  return new AppError("internal", "Unknown error");
}

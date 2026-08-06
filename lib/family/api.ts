"use client";
/**
 * Client fetch helpers for the family API — one place for the error shape,
 * so screens can toast `err.message` and trust it's human-readable.
 */
export async function familyFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { ...init, headers: { "Content-Type": "application/json", ...init?.headers } });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.error?.message ?? "Something went wrong — try again.");
  return json as T;
}

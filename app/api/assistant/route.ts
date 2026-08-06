/**
 * Optional free-text assistant — OFF unless the deployer sets
 * ANTHROPIC_API_KEY. The core assistant needs no network and no model;
 * this route only adds free-form questions on top, inside a hard fence:
 *
 *  • Data minimisation: only the client-computed SUMMARY travels — never
 *    the raw log.
 *  • System prompt: describe-the-data-only, with explicit refusal ground.
 *  • Output filter: dose/medication-change language is caught after the
 *    fact and replaced with the care-team hand-off — belt and braces.
 */
import { withAuth } from "@/lib/api/guard";
import { rateLimit } from "@/lib/api/rate-limit";
import { AppError } from "@/lib/errors";
import { NextResponse } from "next/server";
import { z } from "zod";

export const GET = withAuth(async () =>
  NextResponse.json({ available: Boolean(process.env.ANTHROPIC_API_KEY) }));

const schema = z.object({
  question: z.string().min(1).max(500),
  summary: z.string().max(4000)       // aggregates only, composed client-side
});

const SYSTEM = `You are the in-app assistant for GlucoTrack, a diabetes self-tracking notebook. You help one person understand their own recorded data — nothing else.

Hard rules, no exceptions:
- NEVER diagnose, suggest a diagnosis, or interpret symptoms.
- NEVER suggest starting, stopping, or changing any medication or insulin dose, timing, or amount — not even ranges or "typical" doses. If asked, say warmly that dose decisions belong to their care team and offer to help them prepare the question for their doctor instead.
- You may describe trends, averages, gaps and upcoming items from the SUMMARY provided, in plain supportive language.
- Where a trend seems worth acting on, the action you suggest is always: discuss it with their GP, endocrinologist or diabetes educator.
- Keep answers short (2-4 sentences), warm, and specific to the data given. Never invent numbers not present in the summary.`;

/** Post-hoc fence: any dose-adjustment language becomes the hand-off. */
function fence(text: string): string {
  const dosePattern = /(increase|decrease|reduce|raise|lower|adjust|change|take|add)\s+(?:\w+\s+){0,4}(dose|doses|units?|insulin|medication|ozempic|metformin|lantus|novorapid)/i;
  return dosePattern.test(text)
    ? "That's a question about doses or medication changes — exactly the territory that belongs to your care team, not an app. What I can do is help you put the question into words for your next appointment, or show you the data that prompted it."
    : text;
}

export const POST = withAuth(async (req, { user }) => {
  rateLimit(`assistant:${user.id}`, 10, 5 * 60_000, "The assistant");
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new AppError("not_found", "Free-text assistant isn't enabled on this deployment.", 501);
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new AppError("validation_failed", "Ask a shorter question.");

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "claude-sonnet-4-6", max_tokens: 400, system: SYSTEM,
      messages: [{ role: "user", content: `My data summary:\n${parsed.data.summary}\n\nMy question: ${parsed.data.question}` }]
    })
  });
  if (!res.ok) throw new AppError("upstream_error", "The assistant service didn't answer — try again shortly.");
  const data = await res.json();
  const text = (data.content ?? []).filter((b: any) => b.type === "text").map((b: any) => b.text).join("\n").trim();
  return NextResponse.json({ answer: fence(text || "I couldn't put an answer together — try rephrasing?") });
});

// A simple in-memory rate limit for the public demo.
//
// Honest limitation: on serverless hosting (Vercel) each running instance has
// its own memory, so these counters are "best effort", not a hard guarantee.
// The hard ceiling is the spending limit set in the Anthropic Console. The next
// step up would be a shared store such as Upstash Redis.

const HOUR_MS = 60 * 60 * 1000;

export const LIMITS = {
  perVisitorPerHour: Number(process.env.RATE_LIMIT_PER_HOUR ?? 8),
  perDay: Number(process.env.RATE_LIMIT_PER_DAY ?? 150),
};

type Counter = { count: number; resetAt: number };

const visitors = new Map<string, Counter>();
let daily: Counter = { count: 0, resetAt: 0 };

function nextUtcMidnight(now: number): number {
  const d = new Date(now);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1);
}

export type RateLimitResult = { ok: true } | { ok: false; message: string; retryAfterSeconds: number };

/**
 * Counts one question for this visitor, or says why it isn't allowed.
 * With `skipVisitorLimit` (interview codeword) only the daily cap applies.
 */
export function checkRateLimit(
  visitor: string,
  now = Date.now(),
  options: { skipVisitorLimit?: boolean } = {},
): RateLimitResult {
  if (now >= daily.resetAt) daily = { count: 0, resetAt: nextUtcMidnight(now) };
  if (daily.count >= LIMITS.perDay) {
    return {
      ok: false,
      message: "Demoen har nådd dagens grense for spørsmål. Prøv igjen i morgen.",
      retryAfterSeconds: Math.ceil((daily.resetAt - now) / 1000),
    };
  }

  if (options.skipVisitorLimit) {
    daily.count += 1;
    return { ok: true };
  }

  // Forget visitors whose hour is over, so the map doesn't grow forever.
  if (visitors.size > 5_000) {
    for (const [key, counter] of visitors) if (now >= counter.resetAt) visitors.delete(key);
  }

  let counter = visitors.get(visitor);
  if (!counter || now >= counter.resetAt) {
    counter = { count: 0, resetAt: now + HOUR_MS };
    visitors.set(visitor, counter);
  }
  if (counter.count >= LIMITS.perVisitorPerHour) {
    const minutes = Math.max(1, Math.ceil((counter.resetAt - now) / 60_000));
    return {
      ok: false,
      message: `Du har stilt ${LIMITS.perVisitorPerHour} spørsmål den siste timen, som er grensen i denne demoen. Prøv igjen om ${minutes} min.`,
      retryAfterSeconds: Math.ceil((counter.resetAt - now) / 1000),
    };
  }

  counter.count += 1;
  daily.count += 1;
  return { ok: true };
}

/** The visitor's IP address, as reported by the hosting platform's proxy. */
export function visitorId(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  return forwarded?.split(",")[0].trim() || request.headers.get("x-real-ip") || "unknown";
}

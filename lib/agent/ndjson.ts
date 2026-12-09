// Shared by the agent API routes: the rate limit, and turning the agent's
// events into an NDJSON response (one JSON object per line) that the browser
// reads line by line as it arrives.

import { checkRateLimit, visitorId } from "../rate-limit";
import type { Lang } from "../i18n";
import { hasValidUnlock } from "../unlock";
import type { AgentEvent } from "./run-agent";

export const NDJSON_HEADERS = { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" };

/**
 * The demo is public and every agent run costs money: limit it per visitor and per day.
 * Returns a 429 response when the limit is reached, otherwise null.
 * A valid interview-codeword cookie lifts the per-visitor limit (the daily cap stays).
 */
export function rateLimitResponse(request: Request, lang: Lang): Response | null {
  const limit = checkRateLimit(visitorId(request), Date.now(), { skipVisitorLimit: hasValidUnlock(request), lang });
  if (limit.ok) return null;
  return Response.json(
    { error: limit.message },
    { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
  );
}

/** A few fixed events as an NDJSON body (e.g. a notice that needs no agent run). */
export function toNdjson(events: AgentEvent[]): string {
  return events.map((e) => JSON.stringify(e)).join("\n") + "\n";
}

/** Streams the agent's events to the browser as they happen. */
export function streamEvents(events: AsyncGenerator<AgentEvent>): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const { value, done } = await events.next();
      if (done) controller.close();
      else controller.enqueue(encoder.encode(JSON.stringify(value) + "\n"));
    },
    // The browser disconnected: stop the agent (and its API call).
    async cancel() {
      await events.return(undefined);
    },
  });
  return new Response(stream, { headers: NDJSON_HEADERS });
}

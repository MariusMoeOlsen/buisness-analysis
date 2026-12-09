// POST /api/brief
// Runs the weekly growth brief and streams its events back as NDJSON.
// No input is needed: the brief always looks at the whole business.

import { BRIEF_REQUEST, briefAgent } from "@/lib/agent/brief-agent";
import { rateLimitResponse, streamEvents } from "@/lib/agent/ndjson";
import { runAgent } from "@/lib/agent/run-agent";

export const maxDuration = 60;

export async function POST(request: Request) {
  // One brief counts as one question against the demo's limits.
  const limited = rateLimitResponse(request);
  if (limited) return limited;

  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(55_000)]);
  return streamEvents(runAgent([{ role: "user", content: BRIEF_REQUEST }], briefAgent, { signal }));
}

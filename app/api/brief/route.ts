// POST /api/brief
// Runs the weekly growth brief and streams its events back as NDJSON.
// The only input is the language: the brief always looks at the whole business.

import { z } from "zod";
import { BRIEF_REQUEST, briefAgent } from "@/lib/agent/brief-agent";
import { rateLimitResponse, streamEvents } from "@/lib/agent/ndjson";
import { runAgent } from "@/lib/agent/run-agent";
import { LANGS } from "@/lib/i18n";

export const maxDuration = 60;

const Body = z.object({ lang: z.enum(LANGS).default("no") });

export async function POST(request: Request) {
  const { lang } = Body.catch({ lang: "no" }).parse(await request.json().catch(() => ({})));

  // One brief counts as one question against the demo's limits.
  const limited = rateLimitResponse(request, lang);
  if (limited) return limited;

  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(55_000)]);
  return streamEvents(runAgent([{ role: "user", content: BRIEF_REQUEST }], briefAgent, { signal, lang }));
}

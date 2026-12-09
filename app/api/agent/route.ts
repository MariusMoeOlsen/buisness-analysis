// POST /api/agent
// Receives the conversation, runs the analysis agent, and streams its events back
// as NDJSON: one JSON object per line. The browser reads the lines as they arrive.

import { z } from "zod";
import { NDJSON_HEADERS, rateLimitResponse, streamEvents, toNdjson } from "@/lib/agent/ndjson";
import { runAgent } from "@/lib/agent/run-agent";
import { analysisAgent } from "@/lib/agent/tools";
import { LANGS, TEXT } from "@/lib/i18n";
import { createUnlockCookie, isUnlockCode, osloTime } from "@/lib/unlock";

export const maxDuration = 60;

const Body = z.object({
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().trim().min(1).max(4_000) }))
    .min(1)
    .max(30)
    .refine((m) => m.at(-1)?.role === "user", "The last message must be from the user"),
  lang: z.enum(LANGS).default("no"),
});

export async function POST(request: Request) {
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return Response.json({ error: TEXT.no.errors.invalidRequest }, { status: 400 });
  }
  const { messages, lang } = body.data;

  // Interview codeword: lift the per-visitor limit for an hour. Claude is not called.
  if (isUnlockCode(messages.at(-1)!.content)) {
    const { cookie, expiresAt } = createUnlockCookie();
    const message = TEXT[lang].unlocked(osloTime(expiresAt));
    return new Response(toNdjson([{ type: "notice", message }]), {
      headers: { ...NDJSON_HEADERS, "Set-Cookie": cookie },
    });
  }

  const limited = rateLimitResponse(request, lang);
  if (limited) return limited;

  // Stop the agent if the browser disconnects or it runs for too long.
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(55_000)]);
  return streamEvents(runAgent(messages, analysisAgent, { signal, lang }));
}

// POST /api/agent
// Receives the conversation, runs the agent, and streams its events back as
// NDJSON: one JSON object per line. The browser reads the lines as they arrive.

import { z } from "zod";
import { runAgent, type AgentEvent } from "@/lib/agent/run-agent";
import { checkRateLimit, visitorId } from "@/lib/rate-limit";
import { createUnlockCookie, hasValidUnlock, isUnlockCode, osloTime } from "@/lib/unlock";

export const maxDuration = 60;

const Body = z.object({
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().trim().min(1).max(4_000) }))
    .min(1)
    .max(30)
    .refine((m) => m.at(-1)?.role === "user", "The last message must be from the user"),
});

const NDJSON_HEADERS = { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" };
const toNdjson = (events: AgentEvent[]) => events.map((e) => JSON.stringify(e)).join("\n") + "\n";

export async function POST(request: Request) {
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return Response.json({ error: "Ugyldig forespørsel" }, { status: 400 });
  }

  // Interview codeword: lift the per-visitor limit for an hour. Claude is not called.
  if (isUnlockCode(body.data.messages.at(-1)!.content)) {
    const { cookie, expiresAt } = createUnlockCookie();
    const message = `Intervjumodus er på: ingen spørsmålsgrense den neste timen (til kl. ${osloTime(expiresAt)}).`;
    return new Response(toNdjson([{ type: "notice", message }]), {
      headers: { ...NDJSON_HEADERS, "Set-Cookie": cookie },
    });
  }

  // The demo is public and every question costs money: limit it per visitor and per day.
  const limit = checkRateLimit(visitorId(request), Date.now(), { skipVisitorLimit: hasValidUnlock(request) });
  if (!limit.ok) {
    return Response.json(
      { error: limit.message },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  // Stop the agent if the browser disconnects or it runs for too long.
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(55_000)]);
  const events = runAgent(body.data.messages, { signal });
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const { value, done } = await events.next();
      if (done) controller.close();
      else controller.enqueue(encoder.encode(JSON.stringify(value) + "\n"));
    },
    async cancel() {
      await events.return(undefined);
    },
  });

  return new Response(stream, { headers: NDJSON_HEADERS });
}

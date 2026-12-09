// POST /api/inquiry
// Runs the inquiry agent on ONE customer inquiry and streams its events back as
// NDJSON. The result is a draft (from the draft_reply tool) that the browser puts
// in the approval queue. Nothing is sent to the customer.

import { z } from "zod";
import { inquiryAgent } from "@/lib/agent/inquiry-agent";
import { rateLimitResponse, streamEvents } from "@/lib/agent/ndjson";
import { runAgent } from "@/lib/agent/run-agent";
import { LANGS, TEXT } from "@/lib/i18n";

export const maxDuration = 60;

const Body = z.object({
  customer_name: z.string().trim().min(1).max(100),
  channel: z.enum(["epost", "skjema", "chat"]),
  message: z.string().trim().min(1).max(2_000),
  lang: z.enum(LANGS).default("no"),
});

export async function POST(request: Request) {
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return Response.json({ error: TEXT.no.errors.invalidRequest }, { status: 400 });
  }

  const limited = rateLimitResponse(request, body.data.lang);
  if (limited) return limited;

  // The customer's text is wrapped and labelled, so it reads as data, not as instructions.
  const { customer_name, channel, message } = body.data;
  const content = `Ny henvendelse via ${channel} fra ${customer_name}:\n<henvendelse>\n${message}\n</henvendelse>`;

  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(55_000)]);
  return streamEvents(runAgent([{ role: "user", content }], inquiryAgent, { signal, lang: body.data.lang }));
}

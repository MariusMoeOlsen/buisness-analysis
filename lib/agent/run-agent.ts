// The agent loop: a plain tool-use loop over the Claude API, no framework.
//
//   1. Send the conversation + tool definitions to Claude.
//   2. Stream any text back to the UI.
//   3. If Claude asks for tools, run them locally and send the results back.
//   4. Repeat until Claude gives its final answer (or a limit is reached).
//
// The function is an async generator: it yields events (tool calls, tool results,
// text) as they happen, and the API route forwards each one to the browser.

import Anthropic from "@anthropic-ai/sdk";
import type {
  BetaContentBlockParam,
  BetaMessage,
  BetaMessageParam,
  BetaToolResultBlockParam,
  BetaToolUseBlock,
} from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { TEXT, type Lang } from "../i18n";
import type { Toolkit } from "./toolkit";

export const MODEL = "claude-opus-5-5";
/** After this many rounds of tool calls, Claude must answer with what it has. */
export const MAX_TOOL_ROUNDS = 8;

export type ChatTurn = { role: "user" | "assistant"; content: string };

/** What makes one agent different from another: its instructions and its tools. */
export type AgentConfig = Toolkit & {
  system: string;
  /** Optional: extra instructions added to `system` when the visitor reads the English site. */
  english?: string;
  /** Optional: stop as soon as this tool succeeds, because its result IS the answer. */
  finishTool?: string;
};

export type AgentEvent =
  | { type: "tool_call"; id: string; name: string }
  | {
      type: "tool_result";
      id: string;
      name: string;
      label: string;
      input: unknown;
      ok: boolean;
      summary: string;
      output: unknown;
    }
  | { type: "text"; delta: string }
  | { type: "done"; usage: { input_tokens: number; output_tokens: number; tool_rounds: number } }
  | { type: "error"; message: string }
  // Sent by the API route, not by the loop (e.g. "interview mode is on").
  | { type: "notice"; message: string };

export async function* runAgent(
  history: ChatTurn[],
  agent: AgentConfig,
  options: { signal?: AbortSignal; client?: Anthropic; lang?: Lang } = {},
): AsyncGenerator<AgentEvent> {
  const lang = options.lang ?? "no";
  const errors = TEXT[lang].errors;
  // Norwegian uses the prompt as it is; English adds a short language note at the end.
  const system = lang === "en" && agent.english ? `${agent.system}\n\n${agent.english}` : agent.system;
  const usage = { input_tokens: 0, output_tokens: 0, tool_rounds: 0 };

  try {
    const client = options.client ?? new Anthropic();
    const messages: BetaMessageParam[] = history.map((turn) => ({ role: turn.role, content: turn.content }));
    let wroteText = false;
    let unparseableRetries = 0;

    while (true) {
      const finalRound = usage.tool_rounds >= MAX_TOOL_ROUNDS;

      const stream = client.beta.messages.stream(
        {
          model: MODEL,
          max_tokens: 16_000,
          system,
          tools: agent.toolDefinitions,
          // On the final round the tools stay defined (the history refers to
          // them) but Claude is not allowed to call them any more.
          tool_choice: finalRound ? { type: "none" } : { type: "auto" },
          messages,
          output_config: { effort: "medium" },
          // Cache the stable prefix (tools + system prompt) between requests.
          cache_control: { type: "ephemeral" },
          // If a safety classifier declines, the API retries on a fallback model.
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
        },
        { signal: options.signal },
      );

      let message: BetaMessage;
      try {
        let startedTextThisRound = false;
        for await (const event of stream) {
          if (event.type === "content_block_start" && event.content_block.type === "tool_use") {
            // Show the card in the UI as soon as Claude starts the call.
            yield { type: "tool_call", id: event.content_block.id, name: event.content_block.name };
          }
          if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
            if (!startedTextThisRound && wroteText) yield { type: "text", delta: "\n\n" };
            startedTextThisRound = true;
            wroteText = true;
            yield { type: "text", delta: event.delta.text };
          }
        }
        message = await stream.finalMessage();
        unparseableRetries = 0;
      } catch (err) {
        // A tool input that could not be parsed at all (or a dropped connection)
        // is retried twice. Real API errors go to the outer handler.
        if (err instanceof Anthropic.APIError || unparseableRetries++ >= 2) throw err;
        continue;
      }

      usage.input_tokens +=
        message.usage.input_tokens +
        (message.usage.cache_read_input_tokens ?? 0) +
        (message.usage.cache_creation_input_tokens ?? 0);
      usage.output_tokens += message.usage.output_tokens;

      if (message.stop_reason === "refusal") {
        yield { type: "error", message: errors.refusal };
        return;
      }
      if (message.stop_reason === "max_tokens") {
        yield { type: "error", message: errors.tooLong };
        return;
      }

      const toolCalls = message.content.filter((b): b is BetaToolUseBlock => b.type === "tool_use");
      if (toolCalls.length === 0) {
        yield { type: "done", usage };
        return;
      }

      // Keep Claude's message exactly as it was (including thinking blocks).
      messages.push({ role: "assistant", content: message.content as BetaContentBlockParam[] });

      // Run every tool call from this turn, and send all results back in ONE message.
      const results: BetaContentBlockParam[] = [];
      let finished = false;
      for (const call of toolCalls) {
        const outcome = agent.executeTool(call.name, call.input, lang);
        yield {
          type: "tool_result",
          id: call.id,
          name: call.name,
          label: outcome.label,
          input: call.input,
          ok: outcome.ok,
          summary: outcome.summary,
          output: outcome.ok ? outcome.result : { error: outcome.error },
        };
        const result: BetaToolResultBlockParam = {
          type: "tool_result",
          tool_use_id: call.id,
          content: JSON.stringify(outcome.ok ? outcome.result : { error: outcome.error }),
          ...(outcome.ok ? {} : { is_error: true }),
        };
        results.push(result);
        if (outcome.ok && call.name === agent.finishTool) finished = true;
      }
      usage.tool_rounds += 1;

      if (finished) {
        yield { type: "done", usage };
        return;
      }

      if (usage.tool_rounds >= MAX_TOOL_ROUNDS) {
        results.push({
          type: "text",
          text: "Du har brukt opp antall oppslag for dette spørsmålet. Svar nå ut fra dataene du allerede har hentet, og si tydelig hvis noe mangler.",
        });
      }
      messages.push({ role: "user", content: results });
    }
  } catch (err) {
    if (err instanceof Anthropic.APIUserAbortError || options.signal?.aborted) {
      yield { type: "error", message: errors.aborted };
      return;
    }
    console.error("[agent]", err);
    yield { type: "error", message: errorMessage(err, lang) };
  }
}

function errorMessage(err: unknown, lang: Lang): string {
  const errors = TEXT[lang].errors;
  if (err instanceof Anthropic.AuthenticationError) return errors.badKey;
  if (err instanceof Anthropic.RateLimitError) return errors.busy;
  if (err instanceof Anthropic.APIError) return errors.apiError(String(err.status ?? "?"));
  if (err instanceof Anthropic.AnthropicError) return errors.noKey;
  return errors.generic;
}

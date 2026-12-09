// Shared plumbing for agent tools. Each agent lists its tools as specs (a zod
// schema + a function); createToolkit() turns them into:
//   - the tool definitions sent to Claude (the zod schema as JSON Schema), and
//   - executeTool(), which validates Claude's input with the SAME schema and runs it.

import { z } from "zod";
import type { BetaTool } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import type { Lang } from "../i18n";

export type ToolSpec = {
  description: string;
  schema: z.ZodType;
  /** `lang` only changes the short summary shown in the UI, never the result Claude reads. */
  run: (input: never, lang: Lang) => { result: object; summary: string };
  label: (input: never, lang: Lang) => string;
};

export type ToolOutcome =
  | { ok: true; label: string; summary: string; result: object }
  | { ok: false; label: string; summary: string; error: string };

export type Toolkit = {
  toolDefinitions: BetaTool[];
  executeTool: (name: string, input: unknown, lang?: Lang) => ToolOutcome;
};

function toInputSchema(schema: z.ZodType): BetaTool["input_schema"] {
  const { $schema, ...jsonSchema } = z.toJSONSchema(schema) as Record<string, unknown>;
  void $schema;
  return jsonSchema as BetaTool["input_schema"];
}

export function createToolkit(tools: Record<string, ToolSpec>): Toolkit {
  /** Tool definitions in the format the Claude API expects. */
  const toolDefinitions: BetaTool[] = Object.entries(tools).map(([name, spec]) => ({
    name,
    description: spec.description,
    input_schema: toInputSchema(spec.schema),
    // Stream tool inputs as they are generated. The API then doesn't validate
    // them, which is fine: executeTool() validates every input with zod.
    eager_input_streaming: true,
  }));

  /** Validates the input Claude sent and runs the tool. Never throws. */
  function executeTool(name: string, input: unknown, lang: Lang = "no"): ToolOutcome {
    const spec = tools[name];
    if (!spec) return { ok: false, label: name, summary: lang === "en" ? "Unknown tool" : "Ukjent verktøy", error: `Unknown tool: ${name}` };

    const parsed = spec.schema.safeParse(input);
    if (!parsed.success) {
      const error = `Invalid input: ${parsed.error.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`).join("; ")}`;
      return { ok: false, label: name, summary: lang === "en" ? "Invalid input, retrying" : "Ugyldig input, prøver igjen", error };
    }
    const label = spec.label(parsed.data as never, lang);
    try {
      const { result, summary } = spec.run(parsed.data as never, lang);
      return { ok: true, label, summary, result };
    } catch (err) {
      return { ok: false, label, summary: lang === "en" ? "The tool failed" : "Feil ved kjøring av verktøy", error: err instanceof Error ? err.message : String(err) };
    }
  }

  return { toolDefinitions, executeTool };
}

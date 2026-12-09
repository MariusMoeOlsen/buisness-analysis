"use client";

// UI pieces shared by both agents: live tool-call cards, and the reader for the
// NDJSON event stream the API routes send.

import type { AgentEvent } from "@/lib/agent/run-agent";
import { TEXT, type Lang } from "@/lib/i18n";

export type ToolCard = {
  id: string;
  name: string;
  status: "running" | "ok" | "error";
  label?: string;
  summary?: string;
  input?: unknown;
  output?: unknown;
};

/** Returns the tool cards after a tool_call / tool_result event (other events change nothing). */
export function updateToolCards(tools: ToolCard[], event: AgentEvent): ToolCard[] {
  if (event.type === "tool_call") return [...tools, { id: event.id, name: event.name, status: "running" }];
  if (event.type !== "tool_result") return tools;
  const card: ToolCard = {
    id: event.id,
    name: event.name,
    status: event.ok ? "ok" : "error",
    label: event.label,
    summary: event.summary,
    input: event.input,
    output: event.output,
  };
  return tools.some((t) => t.id === event.id) ? tools.map((t) => (t.id === event.id ? card : t)) : [...tools, card];
}

/**
 * POSTs to an agent route and calls onEvent for every event in the NDJSON reply.
 * Problems (rate limit, network, a cut-off stream) arrive as an "error" event,
 * so the caller only has to handle events.
 */
export async function streamAgent(url: string, body: unknown, onEvent: (event: AgentEvent) => void, lang: Lang) {
  const errors = TEXT[lang].errors;
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!response.ok || !response.body) {
      // The route explains refusals (e.g. the rate limit) in a JSON "error" field.
      const json = (await response.json().catch(() => null)) as { error?: string } | null;
      onEvent({ type: "error", message: json?.error ?? errors.unreachable });
      return;
    }

    // Read the NDJSON stream: one JSON event per line.
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = "";
    let finished = false;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += value;
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.trim()) continue;
        const event = JSON.parse(line) as AgentEvent;
        if (event.type === "done" || event.type === "error" || event.type === "notice") finished = true;
        onEvent(event);
      }
    }
    if (!finished) onEvent({ type: "error", message: errors.cutOff });
  } catch {
    onEvent({ type: "error", message: errors.unreachable });
  }
}

/** One tool call. Click to see exactly what was sent to the tool and what came back. */
export function ToolCallCard({ tool, lang }: { tool: ToolCard; lang: Lang }) {
  const t = TEXT[lang].tools;
  return (
    <details className="group rounded-lg border border-zinc-200 bg-zinc-50 text-sm">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 text-zinc-700">
        {tool.status === "running" ? (
          <Spinner />
        ) : tool.status === "ok" ? (
          <span className="text-emerald-600">✓</span>
        ) : (
          <span className="text-amber-600">⚠</span>
        )}
        <span className="shrink-0 font-medium">{tool.label ?? t.pending[tool.name] ?? tool.name}</span>
        {tool.summary && <span className="min-w-0 truncate text-zinc-500">· {tool.summary}</span>}
        <span className="ml-auto hidden font-mono text-xs text-zinc-400 group-open:hidden sm:inline">{tool.name}</span>
      </summary>
      {tool.status !== "running" && (
        <div className="space-y-2 border-t border-zinc-200 px-3 py-2">
          <JsonBlock title={t.input} value={tool.input} />
          <JsonBlock title={t.output} value={tool.output} />
        </div>
      )}
    </details>
  );
}

function JsonBlock({ title, value }: { title: string; value: unknown }) {
  return (
    <div>
      <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">{title}</p>
      <pre className="mt-1 max-h-64 overflow-auto rounded-md bg-zinc-900 p-2 font-mono text-xs text-zinc-100">
        {JSON.stringify(value, null, 2)}
      </pre>
    </div>
  );
}

export function Spinner() {
  return <span className="inline-block size-3.5 animate-spin rounded-full border-2 border-zinc-300 border-t-emerald-600" />;
}

"use client";

import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { AgentEvent, ChatTurn } from "@/lib/agent/run-agent";

type ToolCard = {
  id: string;
  name: string;
  status: "running" | "ok" | "error";
  label?: string;
  summary?: string;
  input?: unknown;
  output?: unknown;
};

type Turn =
  | { role: "user"; text: string }
  | {
      role: "assistant";
      text: string;
      tools: ToolCard[];
      status: "streaming" | "done" | "error" | "notice";
      error?: string;
      notice?: string;
      usage?: { input_tokens: number; output_tokens: number; tool_rounds: number };
    };

const SUGGESTIONS = [
  "Hvorfor falt salget i oktober?",
  "Hvilken kampanje gir best avkastning?",
  "Hvilke kunder bør vi følge opp denne uken?",
  "Hva spør kundene oss mest om?",
  "Hva var fortjenesten vår i oktober?",
];

// Shown while a tool call is still being prepared by Claude.
const PENDING_LABELS: Record<string, string> = {
  get_sales: "Henter salgstall",
  get_campaigns: "Henter kampanjer",
  get_leads: "Henter leads",
  get_inquiries: "Henter kundehenvendelser",
};

const formatNumber = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ");

export function AgentChat() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const busy = turns.at(-1)?.role === "assistant" && (turns.at(-1) as { status: string }).status === "streaming";
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns]);

  /** Applies one streamed event to the assistant turn that is being written. */
  function apply(event: AgentEvent) {
    setTurns((prev) => {
      const last = prev.at(-1);
      if (!last || last.role !== "assistant") return prev;
      const turn = { ...last, tools: [...last.tools] };
      switch (event.type) {
        case "tool_call":
          turn.tools.push({ id: event.id, name: event.name, status: "running" });
          break;
        case "tool_result": {
          const i = turn.tools.findIndex((t) => t.id === event.id);
          const card: ToolCard = {
            id: event.id,
            name: event.name,
            status: event.ok ? "ok" : "error",
            label: event.label,
            summary: event.summary,
            input: event.input,
            output: event.output,
          };
          if (i >= 0) turn.tools[i] = card;
          else turn.tools.push(card);
          break;
        }
        case "text":
          turn.text += event.delta;
          break;
        case "done":
          turn.status = "done";
          turn.usage = event.usage;
          break;
        case "error":
          turn.status = "error";
          turn.error = event.message;
          break;
        case "notice":
          turn.status = "notice";
          turn.notice = event.message;
          break;
      }
      return [...prev.slice(0, -1), turn];
    });
  }

  async function ask(question: string) {
    const text = question.trim();
    if (!text || busy) return;

    // The conversation so far (finished text turns only) is sent with every
    // question, so the agent understands follow-ups like "og i november?".
    const history: ChatTurn[] = [];
    for (const t of turns) {
      if (t.role === "user") history.push({ role: "user", content: t.text });
      else if (t.status === "done" && t.text.trim()) history.push({ role: "assistant", content: t.text });
      else history.pop(); // drop a question whose answer failed, and the codeword turn
    }
    history.push({ role: "user", content: text });

    setInput("");
    setTurns((prev) => [
      ...prev,
      { role: "user", text },
      { role: "assistant", text: "", tools: [], status: "streaming" },
    ]);

    try {
      const response = await fetch("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history }),
      });
      if (!response.ok || !response.body) {
        // The route explains refusals (e.g. the rate limit) in a JSON "error" field.
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        apply({ type: "error", message: body?.error ?? "Kunne ikke nå agenten. Prøv igjen." });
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
          apply(event);
        }
      }
      if (!finished) apply({ type: "error", message: "Forbindelsen ble brutt før svaret var ferdig." });
    } catch {
      apply({ type: "error", message: "Kunne ikke nå agenten. Prøv igjen." });
    }
  }

  return (
    <div className="mt-4 flex flex-1 flex-col">
      <div className="flex-1 space-y-5 pb-4">
        {turns.length === 0 && (
          <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-5">
            <p className="text-sm font-medium text-zinc-700">Prøv et spørsmål:</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  onClick={() => ask(s)}
                  className="rounded-full border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-sm text-zinc-700 hover:border-emerald-300 hover:bg-emerald-50"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {turns.map((turn, i) =>
          turn.role === "user" ? (
            <div key={i} className="flex justify-end">
              <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-emerald-600 px-4 py-2.5 text-white">{turn.text}</div>
            </div>
          ) : (
            <div key={i} className="space-y-2">
              {turn.tools.length > 0 && (
                <div className="space-y-1.5">
                  {turn.tools.map((tool) => (
                    <ToolCallCard key={tool.id} tool={tool} />
                  ))}
                </div>
              )}

              {turn.text && (
                <div className="answer rounded-2xl rounded-bl-sm border border-zinc-200 bg-white px-4 py-3 text-[15px] leading-relaxed">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{turn.text}</ReactMarkdown>
                </div>
              )}

              {turn.status === "streaming" && !turn.text && (
                <p className="flex items-center gap-2 text-sm text-zinc-500">
                  <Spinner /> {turn.tools.length ? "Analyserer dataene…" : "Tenker…"}
                </p>
              )}

              {turn.status === "notice" && (
                <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                  🔓 {turn.notice}
                </p>
              )}

              {turn.status === "error" && (
                <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{turn.error}</p>
              )}

              {turn.usage && (
                <p className="text-xs text-zinc-400">
                  {turn.usage.tool_rounds} runde{turn.usage.tool_rounds === 1 ? "" : "r"} med oppslag ·{" "}
                  {formatNumber(turn.usage.input_tokens)} tokens inn · {formatNumber(turn.usage.output_tokens)} ut
                </p>
              )}
            </div>
          ),
        )}
        <div ref={bottomRef} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(input);
        }}
        className="sticky bottom-0 flex gap-2 border-t border-zinc-200 bg-[var(--background)] py-4"
      >
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              ask(input);
            }
          }}
          rows={1}
          placeholder="Spør om bedriften din…"
          className="min-h-11 flex-1 resize-none rounded-xl border border-zinc-300 bg-white px-4 py-2.5 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
        />
        <button
          type="submit"
          disabled={busy || !input.trim()}
          className="rounded-xl bg-emerald-600 px-4 text-sm font-medium text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Send
        </button>
      </form>
    </div>
  );
}

/** One tool call. Click to see exactly what was sent to the tool and what came back. */
function ToolCallCard({ tool }: { tool: ToolCard }) {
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
        <span className="font-medium">{tool.label ?? PENDING_LABELS[tool.name] ?? tool.name}</span>
        {tool.summary && <span className="truncate text-zinc-500">· {tool.summary}</span>}
        <span className="ml-auto font-mono text-xs text-zinc-400 group-open:hidden">{tool.name}</span>
      </summary>
      {tool.status !== "running" && (
        <div className="space-y-2 border-t border-zinc-200 px-3 py-2">
          <JsonBlock title="Input fra Claude" value={tool.input} />
          <JsonBlock title="Resultat sendt tilbake" value={tool.output} />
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

function Spinner() {
  return <span className="inline-block size-3.5 animate-spin rounded-full border-2 border-zinc-300 border-t-emerald-600" />;
}

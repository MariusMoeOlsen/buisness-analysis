"use client";

import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { AgentEvent, ChatTurn } from "@/lib/agent/run-agent";
import { Spinner, ToolCallCard, streamAgent, updateToolCards, type ToolCard } from "./agent-ui";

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

const formatNumber = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ");

export function AgentChat() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const busy = turns.at(-1)?.role === "assistant" && (turns.at(-1) as { status: string }).status === "streaming";
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns]);

  // A question from a dashboard link (/analyse?q=...) is asked once, right away.
  // The ref stops React's development double-run from asking it twice, and the
  // URL is cleaned so a reload doesn't ask (and pay for) the question again.
  const askedFromLink = useRef(false);
  useEffect(() => {
    if (askedFromLink.current) return;
    askedFromLink.current = true;
    const question = new URLSearchParams(window.location.search).get("q");
    if (!question) return;
    window.history.replaceState(null, "", window.location.pathname);
    void ask(question);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once on mount
  }, []);

  /** Applies one streamed event to the assistant turn that is being written. */
  function apply(event: AgentEvent) {
    setTurns((prev) => {
      const last = prev.at(-1);
      if (!last || last.role !== "assistant") return prev;
      const turn = { ...last, tools: updateToolCards(last.tools, event) };
      switch (event.type) {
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

    await streamAgent("/api/agent", { messages: history }, apply);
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

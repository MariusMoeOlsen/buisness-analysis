"use client";

// "Ukens prioriteringer": one click runs the brief agent, which fetches the data
// itself (shown as live tool cards) and writes three ranked priorities.
// The finished brief is saved in localStorage, so a reload shows it again
// without another (paid) agent run.

import Link from "next/link";
import { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { AgentEvent } from "@/lib/agent/run-agent";
import { TEXT, localePath, type Lang } from "@/lib/i18n";
import { Spinner, ToolCallCard, streamAgent, updateToolCards, type ToolCard } from "./agent-ui";

type Brief = { status: "idle" | "running" | "done" | "error"; tools: ToolCard[]; text: string; error?: string; madeAt?: string };

const EMPTY: Brief = { status: "idle", tools: [], text: "" };

export function GrowthBrief({ lang, leadsHref }: { lang: Lang; leadsHref: string }) {
  const [brief, setBrief] = useState<Brief>(EMPTY);
  const t = TEXT[lang].brief;
  // One saved brief per language (the Norwegian key is the one used before English existed).
  const storageKey = lang === "en" ? "vekstpilot-brief-v1-en" : "vekstpilot-brief-v1";

  // Show the last finished brief, if there is one.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) ?? "null") as Brief | null;
      if (saved?.status === "done") setBrief(saved); // eslint-disable-line react-hooks/set-state-in-effect -- one-time load from localStorage
    } catch {
      // Ignore a broken saved brief.
    }
  }, [storageKey]);

  function apply(event: AgentEvent) {
    setBrief((prev) => {
      const next = { ...prev, tools: updateToolCards(prev.tools, event) };
      if (event.type === "text") next.text += event.delta;
      if (event.type === "error") return { ...next, status: "error", error: event.message };
      if (event.type === "done") {
        const done: Brief = { ...next, status: "done", madeAt: new Date().toISOString() };
        localStorage.setItem(storageKey, JSON.stringify(done));
        return done;
      }
      return next;
    });
  }

  async function makeBrief() {
    if (brief.status === "running") return;
    setBrief({ ...EMPTY, status: "running" });
    await streamAgent("/api/brief", { lang }, apply, lang);
  }

  const running = brief.status === "running";

  return (
    <section className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <h2 className="font-semibold tracking-tight">{t.title}</h2>
          <p className="text-sm text-zinc-600">{t.intro}</p>
        </div>
        <button
          onClick={makeBrief}
          disabled={running}
          className="rounded-lg bg-emerald-600 px-3 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
        >
          {running ? t.making : brief.status === "done" ? t.remake : t.make}
        </button>
      </div>

      {brief.tools.length > 0 && (
        <div className="mt-4 space-y-1.5">
          {brief.tools.map((tool) => (
            <ToolCallCard key={tool.id} tool={tool} lang={lang} />
          ))}
        </div>
      )}

      {running && !brief.text && (
        <p className="mt-3 flex items-center gap-2 text-sm text-zinc-500">
          <Spinner /> {brief.tools.length ? t.thinking : t.fetching}
        </p>
      )}

      {brief.text && (
        <div className="answer mt-4 rounded-xl border border-zinc-200 bg-white px-4 py-3 text-[15px] leading-relaxed">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{brief.text}</ReactMarkdown>
        </div>
      )}

      {brief.status === "error" && (
        <p className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{brief.error}</p>
      )}

      {brief.status === "done" && (
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm font-medium">
          <Link href={leadsHref} className="text-emerald-700 hover:text-emerald-900">
            {t.followLeads} →
          </Link>
          <Link href={localePath(lang, "/innboks")} className="text-emerald-700 hover:text-emerald-900">
            {t.answerInquiries} →
          </Link>
          {brief.madeAt && (
            <span className="font-normal text-zinc-500">
              {t.madeAt} {new Date(brief.madeAt).toLocaleString(t.locale, { dateStyle: "short", timeStyle: "short" })}
            </span>
          )}
        </div>
      )}
    </section>
  );
}

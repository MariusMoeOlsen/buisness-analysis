"use client";

// The inbox and the approval queue. For each inquiry the inquiry agent makes a
// draft; a person reads it, can edit it, and approves or rejects it. Approving
// only marks it "sent (simulated)": nothing leaves the browser.
//
// The queue is saved in localStorage, so every visitor has their own sandbox and
// nothing is stored on the server.

import { useEffect, useState } from "react";
import type { Draft } from "@/lib/agent/inquiry-agent";
import type { AgentEvent } from "@/lib/agent/run-agent";
import { TEXT, type Lang } from "@/lib/i18n";
import { Spinner, ToolCallCard, streamAgent, updateToolCards, type ToolCard } from "./agent-ui";

export type InboxInquiry = {
  id: string;
  customer_name: string;
  channel: "epost" | "skjema" | "chat";
  message: string;
  received_at: string;
};

// The statuses are stored in Norwegian (also in localStorage); TEXT[lang].inbox.status
// gives the label to show.
type Status = "ny" | "lager utkast" | "venter på godkjenning" | "sendt (simulert)" | "avvist" | "feil";

type ItemState = { status: Status; tools: ToolCard[]; draft?: Draft; reply?: string; error?: string };

type Saved = { custom: InboxInquiry[]; states: Record<string, ItemState> };

const STORAGE_KEY = "vekstpilot-innboks-v1";
const EMPTY: ItemState = { status: "ny", tools: [] };

const PRIORITY_STYLES: Record<Draft["priority"], string> = {
  høy: "bg-red-100 text-red-800",
  middels: "bg-amber-100 text-amber-800",
  lav: "bg-zinc-100 text-zinc-700",
};

const STATUS_STYLES: Record<Status, string> = {
  ny: "bg-sky-100 text-sky-800",
  "lager utkast": "bg-zinc-100 text-zinc-700",
  "venter på godkjenning": "bg-amber-100 text-amber-800",
  "sendt (simulert)": "bg-emerald-100 text-emerald-800",
  avvist: "bg-zinc-200 text-zinc-600",
  feil: "bg-red-100 text-red-800",
};

const formatTime = (iso: string, lang: Lang) => {
  const [date, time] = iso.split("T");
  const [, month, day] = date.split("-");
  return TEXT[lang].inbox.time(Number(day), Number(month), time.slice(0, 5));
};

export function Inbox({ lang, inquiries }: { lang: Lang; inquiries: InboxInquiry[] }) {
  const t = TEXT[lang].inbox;
  const [saved, setSaved] = useState<Saved>({ custom: [], states: {} });
  const [loaded, setLoaded] = useState(false);

  // Load the queue after the first render (localStorage only exists in the browser).
  // A run that was interrupted by a reload starts over as "ny".
  useEffect(() => {
    try {
      const data = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as Saved | null;
      if (data) {
        for (const [id, state] of Object.entries(data.states)) {
          if (state.status === "lager utkast") data.states[id] = EMPTY;
        }
        setSaved(data); // eslint-disable-line react-hooks/set-state-in-effect -- one-time load from localStorage
      }
    } catch {
      // Ignore a broken saved queue and start empty.
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (loaded) localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
  }, [saved, loaded]);

  const all = [...saved.custom, ...inquiries];
  const stateOf = (id: string) => saved.states[id] ?? EMPTY;
  const waiting = all.filter((i) => stateOf(i.id).status === "venter på godkjenning").length;
  const busy = all.some((i) => stateOf(i.id).status === "lager utkast");

  function update(id: string, change: (state: ItemState) => ItemState) {
    setSaved((prev) => ({ ...prev, states: { ...prev.states, [id]: change(prev.states[id] ?? EMPTY) } }));
  }

  /** Applies one streamed event from the inquiry agent to an inquiry. */
  function apply(id: string, event: AgentEvent) {
    update(id, (state) => {
      const next = { ...state, tools: updateToolCards(state.tools, event) };
      if (event.type === "tool_result" && event.name === "draft_reply" && event.ok) {
        const draft = (event.output as { draft: Draft }).draft;
        return { ...next, status: "venter på godkjenning", draft, reply: draft.reply };
      }
      if (event.type === "error") return { ...next, status: "feil", error: event.message };
      if (event.type === "done" && !next.draft) {
        return { ...next, status: "feil", error: t.noDraft };
      }
      return next;
    });
  }

  async function makeDraft(inquiry: InboxInquiry) {
    if (busy) return;
    update(inquiry.id, () => ({ status: "lager utkast", tools: [] }));
    const { customer_name, channel, message } = inquiry;
    await streamAgent("/api/inquiry", { customer_name, channel, message, lang }, (event) => apply(inquiry.id, event), lang);
  }

  function addCustom(inquiry: InboxInquiry) {
    setSaved((prev) => ({ ...prev, custom: [inquiry, ...prev.custom] }));
    void makeDraft(inquiry);
  }

  function reset() {
    setSaved({ custom: [], states: {} });
  }

  return (
    <div className="mt-5 space-y-4">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span className="rounded-full bg-amber-100 px-3 py-1 font-medium text-amber-800">
          {t.waiting(waiting)}
        </span>
        <span className="text-zinc-500">{t.count(all.length)}</span>
        <button onClick={reset} disabled={busy} className="ml-auto text-zinc-500 underline hover:text-zinc-800 disabled:opacity-40">
          {t.reset}
        </button>
      </div>

      <CustomInquiryForm lang={lang} disabled={busy} onSubmit={addCustom} />

      {all.map((inquiry) => (
        <InquiryCard
          key={inquiry.id}
          lang={lang}
          inquiry={inquiry}
          state={stateOf(inquiry.id)}
          busy={busy}
          onDraft={() => makeDraft(inquiry)}
          onEdit={(reply) => update(inquiry.id, (s) => ({ ...s, reply }))}
          onApprove={() => update(inquiry.id, (s) => ({ ...s, status: "sendt (simulert)" }))}
          onReject={() => update(inquiry.id, (s) => ({ ...s, status: "avvist" }))}
        />
      ))}
    </div>
  );
}

function InquiryCard(props: {
  lang: Lang;
  inquiry: InboxInquiry;
  state: ItemState;
  busy: boolean;
  onDraft: () => void;
  onEdit: (reply: string) => void;
  onApprove: () => void;
  onReject: () => void;
}) {
  const { lang, inquiry, state, busy } = props;
  const t = TEXT[lang].inbox;
  const { draft } = state;
  const canDraft = state.status === "ny" || state.status === "feil" || state.status === "avvist";

  return (
    <article className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <span className="font-semibold">{inquiry.customer_name}</span>
        <span className="text-zinc-500">
          {t.channels[inquiry.channel]} · {formatTime(inquiry.received_at, lang)}
        </span>
        <span className={`ml-auto rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_STYLES[state.status]}`}>
          {t.status[state.status]}
        </span>
      </header>
      <p className="mt-2 whitespace-pre-wrap text-zinc-800">{inquiry.message}</p>

      {state.tools.length > 0 && (
        <div className="mt-3 space-y-1.5">
          {state.tools.map((tool) => (
            <ToolCallCard key={tool.id} tool={tool} lang={lang} />
          ))}
        </div>
      )}

      {state.status === "lager utkast" && state.tools.length === 0 && (
        <p className="mt-3 flex items-center gap-2 text-sm text-zinc-500">
          <Spinner /> {t.reading}
        </p>
      )}

      {state.status === "feil" && (
        <p className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{state.error}</p>
      )}

      {draft && state.status !== "lager utkast" && (
        <div className="mt-3 rounded-lg border border-zinc-200 bg-zinc-50 p-3">
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
            <span className="rounded-full bg-white px-2 py-0.5 text-zinc-700 ring-1 ring-zinc-200">{t.categories[draft.category]}</span>
            <span className={`rounded-full px-2 py-0.5 ${PRIORITY_STYLES[draft.priority]}`}>{t.priority(draft.priority)}</span>
            {draft.escalate && (
              <span className="rounded-full bg-red-600 px-2 py-0.5 text-white">{t.escalate}</span>
            )}
          </div>
          <p className="mt-2 text-sm text-zinc-600">
            <span className="font-medium text-zinc-700">{t.assessment}</span> {draft.reason}
          </p>

          {state.status === "venter på godkjenning" ? (
            <>
              <label className="mt-3 block text-xs font-medium uppercase tracking-wide text-zinc-500" htmlFor={`reply-${inquiry.id}`}>
                {t.draftLabel}
              </label>
              <textarea
                id={`reply-${inquiry.id}`}
                value={state.reply ?? ""}
                onChange={(e) => props.onEdit(e.target.value)}
                rows={7}
                className="mt-1 w-full rounded-lg border border-zinc-300 bg-white p-2 text-sm leading-relaxed focus:border-emerald-500 focus:outline-none"
              />
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  onClick={props.onApprove}
                  disabled={!state.reply?.trim()}
                  className="rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-40"
                >
                  {t.approve}
                </button>
                <button
                  onClick={props.onReject}
                  className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-100"
                >
                  {t.reject}
                </button>
              </div>
            </>
          ) : (
            <p className="mt-3 whitespace-pre-wrap rounded-lg bg-white p-2 text-sm text-zinc-700 ring-1 ring-zinc-200">
              {state.reply}
            </p>
          )}
        </div>
      )}

      {canDraft && (
        <button
          onClick={props.onDraft}
          disabled={busy}
          className="mt-3 rounded-lg bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-40"
        >
          {state.status === "ny" ? t.makeDraft : t.remakeDraft}
        </button>
      )}
    </article>
  );
}

function CustomInquiryForm(props: { lang: Lang; disabled: boolean; onSubmit: (inquiry: InboxInquiry) => void }) {
  const { disabled, onSubmit } = props;
  const t = TEXT[props.lang].inbox;
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !message.trim() || disabled) return;
    const now = new Date();
    onSubmit({
      id: `egen-${now.getTime()}`,
      customer_name: name.trim(),
      channel: "skjema",
      message: message.trim(),
      // Shown in the demo's own time zone, as the other inquiries are.
      received_at: now.toLocaleString("sv-SE", { timeZone: "Europe/Oslo" }).replace(" ", "T"),
    });
    setName("");
    setMessage("");
  }

  return (
    <details className="rounded-xl border border-dashed border-zinc-300 bg-white">
      <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-zinc-700">
        {t.formSummary}
      </summary>
      <form onSubmit={submit} className="space-y-2 px-4 pb-4">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t.namePlaceholder}
          maxLength={100}
          className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
        />
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder={t.messagePlaceholder}
          maxLength={2000}
          rows={3}
          className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={disabled || !name.trim() || !message.trim()}
          className="rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-40"
        >
          {t.submit}
        </button>
      </form>
    </details>
  );
}

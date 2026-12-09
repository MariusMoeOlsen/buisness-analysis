# VekstPilot AI

A demo AI growth assistant for a small Norwegian business ("Romsdal Varme AS", fictional). It's a
portfolio project for a technology consultant job application, so the code must stay **simple
enough to explain line by line**. See `PLAN.md` for scope and milestones.

@AGENTS.md

## Stack

Next.js 16 (App Router, TypeScript, Tailwind 4) · `@anthropic-ai/sdk` with a plain tool-use loop
(no agent framework) · model `claude-opus-5-5` · zod · CSV data read with papaparse · Vercel.

## Map

| Path | What it is |
|---|---|
| `lib/agent/run-agent.ts` | The tool-use loop (async generator yielding events), shared by both agents via `AgentConfig` |
| `lib/agent/toolkit.ts` | Turns tool specs (zod schema + function) into Claude tool definitions and a validating `executeTool` |
| `lib/agent/tools.ts` | Analysis agent: read-only data tools, plus `analysisAgent` |
| `lib/agent/inquiry-agent.ts` | Inquiry agent: prompt, `lookup_company_info` (read-only) and `draft_reply` (only queues a draft, never sends) |
| `lib/company-info.ts` | Fictional company facts: the only things the inquiry agent may promise |
| `lib/agent/system-prompt.ts` | Shared data rules + the analysis agent's and the weekly brief's instructions (Norwegian) |
| `lib/agent/brief-agent.ts`, `app/api/brief/route.ts`, `components/growth-brief.tsx` | Weekly growth brief on the dashboard: analysis tools, brief prompt, saved in localStorage |
| `lib/agent/ndjson.ts` | Shared by the API routes: rate limit response and NDJSON streaming |
| `app/api/agent/route.ts` | POST route for the analysis chat: validates, codeword, rate limit, streams events |
| `app/api/inquiry/route.ts` | POST route: runs the inquiry agent on one inquiry |
| `lib/rate-limit.ts` | In-memory, best-effort rate limit for the public demo |
| `lib/unlock.ts` | Interview codeword (`UNLOCK_CODE` env var) that lifts the per-visitor limit for 1 h via a signed HttpOnly cookie. Never hardcode the codeword |
| `lib/data.ts` | The ONLY module that reads the CSV files (swap for a database here) |
| `data/*.csv` | Generated demo data. Do not edit by hand |
| `scripts/seed.ts`, `scripts/planted-facts.ts` | Generate the CSVs and check the planted facts |
| `scripts/eval-agent.ts` | Test questions against the live agent |
| `lib/i18n.ts` | Norwegian/English: every UI text in both languages (`TEXT`), `localePath`, `money` |
| `proxy.ts` | Language URLs: `/…` is Norwegian (rewritten to `app/[lang]` with `no`), `/en/…` is English |
| `app/[lang]/page.tsx` | Dashboard (front page): numbers from the same `executeTool` the agent uses, no AI calls |
| `components/dashboard.tsx`, `components/revenue-chart.tsx` | Dashboard pieces; the chart is plain HTML bars (no chart library) |
| `components/agent-chat.tsx` | Analysis chat UI (`/analyse?q=…` asks a question once on load) |
| `components/language-switch.tsx` | The NO/EN link in the header |
| `components/inbox.tsx` | `/innboks`: inquiries + approval queue (state in localStorage) |
| `components/agent-ui.tsx` | Shared: tool-call cards and the NDJSON stream reader |

## Commands

- `npm run dev`: dev server on http://localhost:3000
- `npm run seed`: regenerate `data/*.csv` and check the planted facts (must print "All planted facts hold")
- `npm run eval`: run the test cases for both agents against the real API (about $0.40; `-- analyse` or `-- innboks` for one; needs `ANTHROPIC_API_KEY` in `.env.local`)
- `npx tsc --noEmit`, `npm run lint`, `npm run build`: must all pass before a PR

## Claude Code helpers (in `.claude/`)

- **`/eval-check`** (`.claude/skills/eval-check/SKILL.md`): runs the checks above, asks before the paid eval, and reports what passed or failed. Run it before every PR.
- **`data-guardian`** subagent (`.claude/agents/data-guardian.md`): read-only check that the planted numbers agree across `seed.ts`, `planted-facts.ts`, `eval-agent.ts` and `company-info.ts`. Use it after any data change.

## Rules

- **Never put API keys in code, logs or commits.** Keys live only in `.env.local` (gitignored) and in Vercel's environment variables.
- **All data is fictional.** Never add real personal data; the repo is public.
- **Tools compute, Claude explains.** Tools return finished totals, differences and percentages. Don't make the model do arithmetic.
- **Agent tools are read-only.** Anything that acts (e.g. sending a reply) must go through human approval.
- **Change data only through `scripts/seed.ts`.** If you change a planted number, update `scripts/planted-facts.ts` and `scripts/eval-agent.ts` too.
- **User-facing text goes in `lib/i18n.ts`, in both Norwegian (bokmål, the default) and English.** Code, comments and docs are in English. The demo data and the agents' core prompts stay Norwegian; `english` in `AgentConfig` adds the language note for `/en`.
- **Keep it explainable.** Prefer a few clear lines over a clever abstraction or a new dependency.

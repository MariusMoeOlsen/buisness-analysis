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
| `lib/agent/run-agent.ts` | The tool-use loop (async generator yielding events) |
| `lib/agent/tools.ts` | Read-only tools: one zod schema each, used for the tool definition and for validation |
| `lib/agent/system-prompt.ts` | The agent's instructions (Norwegian) |
| `app/api/agent/route.ts` | POST route: validates, rate-limits, streams agent events as NDJSON |
| `lib/rate-limit.ts` | In-memory, best-effort rate limit for the public demo |
| `lib/unlock.ts` | Interview codeword (`UNLOCK_CODE` env var) that lifts the per-visitor limit for 1 h via a signed HttpOnly cookie. Never hardcode the codeword |
| `lib/data.ts` | The ONLY module that reads the CSV files (swap for a database here) |
| `data/*.csv` | Generated demo data. Do not edit by hand |
| `scripts/seed.ts`, `scripts/planted-facts.ts` | Generate the CSVs and check the planted facts |
| `scripts/eval-agent.ts` | Test questions against the live agent |
| `components/agent-chat.tsx` | Chat UI with live tool-call cards |

## Commands

- `npm run dev`: dev server on http://localhost:3000
- `npm run seed`: regenerate `data/*.csv` and check the planted facts (must print "All planted facts hold")
- `npm run eval`: run the test questions against the real API (costs about $0.25; needs `ANTHROPIC_API_KEY` in `.env.local`)
- `npx tsc --noEmit`, `npm run lint`, `npm run build`: must all pass before a PR

## Rules

- **Never put API keys in code, logs or commits.** Keys live only in `.env.local` (gitignored) and in Vercel's environment variables.
- **All data is fictional.** Never add real personal data; the repo is public.
- **Tools compute, Claude explains.** Tools return finished totals, differences and percentages. Don't make the model do arithmetic.
- **Agent tools are read-only.** Anything that acts (e.g. sending a reply) must go through human approval.
- **Change data only through `scripts/seed.ts`.** If you change a planted number, update `scripts/planted-facts.ts` and `scripts/eval-agent.ts` too.
- **Use Norwegian (bokmål) for user-facing text, and English for code, comments and docs.**
- **Keep it explainable.** Prefer a few clear lines over a clever abstraction or a new dependency.

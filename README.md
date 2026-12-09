# VekstPilot AI

An AI growth assistant for small and medium-sized Norwegian businesses. The owner asks questions
about sales, campaigns, leads and customer inquiries. A Claude agent fetches the data with tools
before it answers, and shows every lookup it makes.

> **Demo with fictional data.** The company "Romsdal Varme AS" and all its numbers are made up.

**Live demo:** _link coming after the first deploy_

**Status:** work in progress. Done: a dashboard (`/`), the analysis agent (`/analyse`) and the
inquiry agent with a human approval queue (`/innboks`). Still to come: a write-up of how it was
built. See [PLAN.md](PLAN.md).

## How it works (short version)

- **A plain tool-use loop** on the Claude API (`lib/agent/run-agent.ts`), with no framework.
- **Two agents on the same loop.** The analysis agent has four read-only data tools (`lib/agent/tools.ts`). They return numbers that are already computed, so the model explains them but never calculates or invents them. The inquiry agent (`lib/agent/inquiry-agent.ts`) looks up company facts and drafts replies, but **a person approves every draft** and nothing is ever sent.
- **Every tool call is streamed to the browser** as it happens, and you can expand it to see the exact input and output.
- **Known facts are planted in the generated data.** They're checked automatically (`npm run seed`), and the agent is tested against them (`npm run eval`).

## Run it locally

```bash
npm install
cp .env.example .env.local   # then add your ANTHROPIC_API_KEY
npm run dev                  # http://localhost:3000/analyse
```

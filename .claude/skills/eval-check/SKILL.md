---
name: eval-check
description: Run VekstPilot's quality checks before a PR (planted data facts, typecheck, lint, build, and optionally the paid agent eval) and report in plain language what passed, what failed and where to look. Use when the user types /eval-check, asks "is this ready for a PR?", or after changing the seed data, the agent tools or the system prompts.
---

# /eval-check: is this ready for a PR?

Run the project's checks in the order below and finish with ONE short report. Work in the repo
root. Run each command, read its output, and keep going even when one fails: the report should
show the whole picture.

## 1. The free checks (always run)

| # | Command | Passes when |
|---|---|---|
| 1 | `npm run seed` | The last line is `All planted facts hold ✓` |
| 2 | `git status --short data/` | Prints nothing: regenerating the data must not change it. If the CSVs changed, someone changed `scripts/seed.ts`, and the planted numbers may have moved |
| 3 | `npx tsc --noEmit` | No output |
| 4 | `npm run lint` | No errors (warnings are OK, but list them) |
| 5 | `npm run build` | `✓ Compiled successfully` and the route list is printed |

If step 2 shows changed CSVs, or `git diff main --name-only` lists `scripts/seed.ts`,
`scripts/planted-facts.ts`, `scripts/eval-agent.ts` or `lib/company-info.ts`, also hand the
change to the **data-guardian** subagent and include its verdict in the report.

## 2. The paid check (only with a yes)

`npm run eval` calls the real Claude API and costs about $0.40 (`-- analyse` or `-- innboks`
runs one agent, for about half). **Ask before running it**, with the cost in the question. Run it
when the change touches `lib/agent/`, `lib/company-info.ts`, the system prompts or the seed. It
passes when every case shows ✓ and the last lines say `5/5` and `3/3`.

Never print or read `.env.local`: it holds the API key.

## 3. The report

Keep it short, in this shape:

```
/eval-check: READY FOR PR ✅   (or: NOT READY ❌)

✅ Planted facts      All planted facts hold
✅ Data unchanged     data/*.csv identical after regenerating
❌ Typecheck          components/inbox.tsx:42 — Property 'reply' does not exist on type …
✅ Lint
✅ Build
⏭  Agent eval        skipped (costs ~$0.40; run with: npm run eval)
```

Under the table, for each ❌, write one or two sentences: what broke, the file and line, and the
likely fix. Don't fix anything unless the user asks. This skill only checks.

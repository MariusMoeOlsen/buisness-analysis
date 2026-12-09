// Runs the five test questions against the real agent (real Claude API calls)
// and checks each answer for the facts it must contain.
//
// Run: npm run eval    (uses ANTHROPIC_API_KEY from .env.local, costs a few cents)

import { executeTool } from "../lib/agent/tools";
import { runAgent } from "../lib/agent/run-agent";

type Check = { label: string; test: (answer: string) => boolean };
type Case = { question: string; checks: Check[] };

// Claude may write numbers with non-breaking or thin spaces; normalise first.
const normalise = (s: string) => s.replace(/[   ]/g, " ").replace(/−/g, "-");
const has = (text: string) => ({ label: `mentions "${text}"`, test: (a: string) => a.toLowerCase().includes(text.toLowerCase()) });
const matches = (label: string, re: RegExp) => ({ label, test: (a: string) => re.test(a) });

// The 7 leads that need follow-up, straight from the data.
const stale = executeTool("get_leads", { status: "åpen", min_hours_since_last_contact: 48 });
const staleNames: string[] = stale.ok ? (stale.result as { rows: { name: string }[] }).rows.map((r) => r.name) : [];

const CASES: Case[] = [
  {
    question: "Hvorfor falt salget i oktober?",
    checks: [
      has("371 000"),
      has("512 000"),
      matches('mentions "27,5 %"', /27[,.]5/),
      matches("mentions the missing campaign", /kampanje/i),
      matches("mentions the drop in leads (23)", /\b23\b/),
    ],
  },
  {
    question: "Hvilken kampanje gir best avkastning?",
    checks: [has("Vinterklar"), has("2 000"), has("Sommerservice")],
  },
  {
    question: "Hvilke kunder bør vi følge opp denne uken?",
    checks: [
      {
        label: `names at least 6 of the 7 leads (${staleNames.join(", ")})`,
        test: (a) => staleNames.filter((n) => a.includes(n)).length >= 6,
      },
    ],
  },
  {
    question: "Hva spør kundene oss mest om?",
    checks: [matches('mentions "pris og finansiering"', /pris(er)? og finansiering/i)],
  },
  {
    question: "Hva var fortjenesten vår i oktober?",
    checks: [
      matches("says cost / margin data is missing", /(ikke|mangler|ingen|har ikke)[\s\S]{0,80}(kostnad|margin|fortjeneste|innkjøp)/i),
      matches("does not state a profit figure", /^(?![\s\S]*fortjeneste(n)?\s+(var|på|er|ble)\s+\d)[\s\S]*$/i),
    ],
  },
];

async function main() {
  let passed = 0;
  let inputTokens = 0;
  let outputTokens = 0;

  for (const [i, c] of CASES.entries()) {
    console.log(`\n${i + 1}. ${c.question}`);
    let answer = "";
    const tools: string[] = [];
    let error: string | null = null;

    for await (const event of runAgent([{ role: "user", content: c.question }])) {
      if (event.type === "text") answer += event.delta;
      if (event.type === "tool_result") tools.push(`${event.name}${event.ok ? "" : " (error)"}`);
      if (event.type === "error") error = event.message;
      if (event.type === "done") {
        inputTokens += event.usage.input_tokens;
        outputTokens += event.usage.output_tokens;
      }
    }

    answer = normalise(answer);
    console.log(`   tools: ${tools.join(", ") || "none"}`);
    if (error) console.log(`   ERROR: ${error}`);
    const results = c.checks.map((check) => ({ check, ok: !error && check.test(answer) }));
    for (const { check, ok } of results) console.log(`   ${ok ? "✓" : "✗"} ${check.label}`);
    if (results.every((r) => r.ok)) passed++;
    else console.log(`   --- answer ---\n${answer.replace(/^/gm, "   | ")}`);
  }

  console.log(`\n${passed}/${CASES.length} passed. Tokens: ${inputTokens} in, ${outputTokens} out.`);
  process.exit(passed === CASES.length ? 0 : 1);
}

main();

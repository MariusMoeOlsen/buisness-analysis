// The facts planted in the demo data, checked through the agent's real tools.
// If any of these fail, the test questions' expected answers are wrong too.

import { executeTool } from "../lib/agent/tools";

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

function run(name: string, input: object): Json {
  const outcome = executeTool(name, input);
  if (!outcome.ok) throw new Error(`${name} failed: ${outcome.error}`);
  return outcome.result as Json;
}

export function checkPlantedFacts(): string[] {
  const failures: string[] = [];
  const expect = (label: string, actual: unknown, expected: unknown) => {
    if (JSON.stringify(actual) !== JSON.stringify(expected)) {
      failures.push(`${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
    }
  };

  // Revenue per month
  const months = run("get_sales", { from: "2026-06-01", to: "2026-11-30", group_by: "month" });
  expect(
    "Revenue by month",
    months.rows.map((r: Json) => r.revenue_nok),
    [455_000, 398_000, 471_000, 512_000, 371_000, 482_500],
  );

  // October vs September
  const october = run("get_sales", { from: "2026-10-01", to: "2026-10-31", group_by: "product", compare_to_previous_period: true });
  expect("October revenue", october.total_nok, 371_000);
  expect("September revenue (previous period)", october.previous_period.total_nok, 512_000);
  expect("October change", [october.previous_period.change_nok, october.previous_period.change_pct], [-141_000, -27.5]);
  expect("Heat pumps Sep -> Oct", [october.previous_period.heat_pumps_sold, october.heat_pumps_sold], [21, 13]);

  // New leads per month and slow first responses
  const leadCounts: number[] = [];
  const slow: number[] = [];
  for (const [from, to] of [
    ["2026-06-01", "2026-06-30"],
    ["2026-07-01", "2026-07-31"],
    ["2026-08-01", "2026-08-31"],
    ["2026-09-01", "2026-09-30"],
    ["2026-10-01", "2026-10-31"],
    ["2026-11-01", "2026-11-30"],
  ]) {
    const leads = run("get_leads", { from, to });
    leadCounts.push(leads.count);
    slow.push(leads.first_response.over_48h_or_never);
  }
  expect("New leads by month", leadCounts, [34, 28, 41, 52, 23, 47]);
  expect("Slow first response, Sep and Oct", [slow[3], slow[4]], [2, 9]);

  // Campaigns
  const campaigns = run("get_campaigns", { from: "2026-06-01", to: "2026-11-30" });
  const byName = Object.fromEntries(campaigns.campaigns.map((c: Json) => [c.name, c]));
  expect("Sommerservice", [byName["Sommerservice"]?.spend_nok, byName["Sommerservice"]?.sales, byName["Sommerservice"]?.cost_per_sale_nok], [15_000, 3, 5_000]);
  expect("Høsttilbud varmepumpe", [byName["Høsttilbud varmepumpe"]?.spend_nok, byName["Høsttilbud varmepumpe"]?.sales, byName["Høsttilbud varmepumpe"]?.cost_per_sale_nok], [38_000, 14, 2_714]);
  expect("Vinterklar", [byName["Vinterklar"]?.spend_nok, byName["Vinterklar"]?.sales, byName["Vinterklar"]?.cost_per_sale_nok], [24_000, 12, 2_000]);
  expect("Campaign leads", campaigns.campaigns.map((c: Json) => c.leads), [18, 46, 28]);
  expect("Lowest / highest cost per sale", [campaigns.lowest_cost_per_sale, campaigns.highest_cost_per_sale], ["Vinterklar", "Sommerservice"]);
  expect("No campaign in October", campaigns.periods_without_campaign, [{ from: "2026-08-01", to: "2026-08-14", days: 14 }, { from: "2026-10-01", to: "2026-10-31", days: 31 }]);

  // Leads that need follow-up today
  const stale = run("get_leads", { status: "åpen", min_hours_since_last_contact: 48 });
  expect("Open leads without contact for 48+ hours", stale.count, 7);

  // Customer inquiries in November
  const inquiries = run("get_inquiries", { from: "2026-11-01", to: "2026-11-30" });
  expect("November inquiries", inquiries.count, 50);
  // Shown on the dashboard, in the inbox and checked by the weekly brief eval.
  expect("Unhandled inquiries in November", inquiries.unhandled, 6);
  expect("Top topic in November", inquiries.by_topic[0], { topic: "pris og finansiering", count: 16, pct: 32 });

  // Outside the data
  const outside = executeTool("get_sales", { from: "2025-10-01", to: "2025-10-31", group_by: "month" });
  expect("Outside coverage is refused", outside.ok && (outside.result as Json).error, "outside_coverage");

  return failures;
}

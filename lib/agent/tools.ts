// The analysis agent's tools. All of them are READ-ONLY.
//
// Design rule: the code does the maths, Claude does the explaining. Every tool
// returns totals, differences and percentages that are already computed, so the
// model never has to add up rows itself (which is where invented numbers come from).
//
// Each tool has ONE zod schema. It is converted to JSON Schema to describe the
// tool to Claude, and the same schema validates whatever Claude sends back.

import { z } from "zod";
import type { BetaTool } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { DATA_COVERAGE, NOW, OPEN_STATUSES, TODAY, loadData, getCustomerName, type Lead, type LeadStatus } from "../data";
import { addDays, daysInclusive, hoursBetween, inRange, isoWeekKey, lastDayOfMonth, monthKey } from "../dates";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const MAX_ROWS = 25;
const MONTH_NAMES = ["januar", "februar", "mars", "april", "mai", "juni", "juli", "august", "september", "oktober", "november", "desember"];

const round1 = (n: number) => Math.round(n * 10) / 10;
const pct = (part: number, whole: number) => (whole === 0 ? null : round1((part / whole) * 100));
const changePct = (now: number, before: number) => (before === 0 ? null : round1(((now - before) / before) * 100));

/** 371000 -> "371 000 kr" (plain spaces, so it is easy to read and to test). */
export function nok(n: number): string {
  const digits = String(Math.round(Math.abs(n))).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return `${n < 0 ? "-" : ""}${digits} kr`;
}

function monthLabel(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return `${MONTH_NAMES[m - 1]} ${y}`;
}

/** A readable period for the UI: "oktober 2026", "juni – november 2026" or "3.10.2026 – 17.10.2026". */
function periodLabel(from: string, to: string): string {
  const wholeMonths = from.endsWith("-01") && to === lastDayOfMonth(monthKey(to));
  if (wholeMonths && monthKey(from) === monthKey(to)) return monthLabel(monthKey(from));
  if (wholeMonths && from.slice(0, 4) === to.slice(0, 4)) {
    return `${monthLabel(monthKey(from)).split(" ")[0]} – ${monthLabel(monthKey(to))}`;
  }
  if (wholeMonths) return `${monthLabel(monthKey(from))} – ${monthLabel(monthKey(to))}`;
  const short = (d: string) => `${Number(d.slice(8))}.${Number(d.slice(5, 7))}.${d.slice(0, 4)}`;
  return `${short(from)} – ${short(to)}`;
}

/** -27.5 -> "-27,5 %" (Norwegian decimal comma, for the UI). */
const pctText = (n: number | null) => (n === null ? "–" : `${n > 0 ? "+" : ""}${String(n).replace(".", ",")} %`);

type Period = { from: string; to: string; note?: string };
type ToolError = { error: string; message: string; data_coverage: typeof DATA_COVERAGE };

/** Clamps a period to the data we have, or explains why it can't be answered. */
function checkPeriod(from: string, to: string): Period | ToolError {
  if (from > to) {
    return { error: "invalid_period", message: "'from' er etter 'to'.", data_coverage: DATA_COVERAGE };
  }
  if (to < DATA_COVERAGE.from || from > DATA_COVERAGE.to) {
    return {
      error: "outside_coverage",
      message: `Det finnes ingen data for perioden. Datagrunnlaget dekker bare ${DATA_COVERAGE.from} til ${DATA_COVERAGE.to}.`,
      data_coverage: DATA_COVERAGE,
    };
  }
  const clamped = {
    from: from < DATA_COVERAGE.from ? DATA_COVERAGE.from : from,
    to: to > DATA_COVERAGE.to ? DATA_COVERAGE.to : to,
  };
  const note =
    clamped.from !== from || clamped.to !== to
      ? `Perioden er avgrenset til datagrunnlaget (${clamped.from} til ${clamped.to}).`
      : undefined;
  return { ...clamped, note };
}

/** The period of the same length just before. Whole months stay whole months. */
function previousPeriod(from: string, to: string): { from: string; to: string } {
  const wholeMonths = from.endsWith("-01") && to === lastDayOfMonth(monthKey(to));
  if (wholeMonths) {
    const [fy, fm] = from.split("-").map(Number);
    const [ty, tm] = to.split("-").map(Number);
    const months = (ty - fy) * 12 + (tm - fm) + 1;
    const start = new Date(Date.UTC(fy, fm - 1 - months, 1));
    const prevFrom = start.toISOString().slice(0, 10);
    return { from: prevFrom, to: addDays(from, -1) };
  }
  const length = daysInclusive(from, to);
  return { from: addDays(from, -length), to: addDays(from, -1) };
}

function isError(p: Period | ToolError): p is ToolError {
  return "error" in p;
}

const DateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use the format YYYY-MM-DD");

// ---------------------------------------------------------------------------
// get_sales
// ---------------------------------------------------------------------------
const GetSalesInput = z
  .object({
    from: DateString.describe("First day of the period, YYYY-MM-DD"),
    to: DateString.describe("Last day of the period (inclusive), YYYY-MM-DD"),
    group_by: z.enum(["month", "week", "product"]).describe("How to split the revenue into rows"),
    compare_to_previous_period: z
      .boolean()
      .optional()
      .describe("Also return the period of the same length just before, with the change in kr and %"),
  })
  .strict();

function salesTotals(from: string, to: string) {
  const sales = loadData().sales.filter((s) => inRange(s.date, from, to));
  return {
    sales,
    total_nok: sales.reduce((sum, s) => sum + s.amount_nok, 0),
    heat_pumps_sold: sales.filter((s) => s.product === "varmepumpe").length,
  };
}

function getSales(input: z.infer<typeof GetSalesInput>) {
  const period = checkPeriod(input.from, input.to);
  if (isError(period)) return { result: period, summary: "Ingen data for perioden" };

  const { sales, total_nok, heat_pumps_sold } = salesTotals(period.from, period.to);
  const groups = new Map<string, { revenue_nok: number; count: number }>();
  for (const s of sales) {
    const key = input.group_by === "month" ? monthKey(s.date) : input.group_by === "week" ? isoWeekKey(s.date) : s.product;
    const g = groups.get(key) ?? { revenue_nok: 0, count: 0 };
    g.revenue_nok += s.amount_nok;
    g.count += 1;
    groups.set(key, g);
  }

  const keys = [...groups.keys()].sort();
  if (input.group_by === "product") keys.sort((a, b) => groups.get(b)!.revenue_nok - groups.get(a)!.revenue_nok);
  const rows = keys.map((key, i) => {
    const g = groups.get(key)!;
    const row: Record<string, unknown> = {
      key,
      ...(input.group_by === "month" ? { label: monthLabel(key) } : {}),
      revenue_nok: g.revenue_nok,
      count: g.count,
      share_of_total_pct: pct(g.revenue_nok, total_nok),
    };
    // For time series, the change from the row before is computed here too.
    if (input.group_by !== "product" && i > 0) {
      const prev = groups.get(keys[i - 1])!;
      row.change_from_previous_row_nok = g.revenue_nok - prev.revenue_nok;
      row.change_from_previous_row_pct = changePct(g.revenue_nok, prev.revenue_nok);
    }
    return row;
  });

  const result: Record<string, unknown> = {
    period: { from: period.from, to: period.to },
    total_nok,
    number_of_sales: sales.length,
    heat_pumps_sold,
    group_by: input.group_by,
    rows: rows.slice(0, MAX_ROWS),
    ...(rows.length > MAX_ROWS ? { truncated: true } : {}),
    ...(period.note ? { note: period.note } : {}),
    data_coverage: DATA_COVERAGE,
  };

  let summary = `${nok(total_nok)}, ${heat_pumps_sold} varmepumper`;
  if (input.compare_to_previous_period) {
    const prev = previousPeriod(period.from, period.to);
    const prevCheck = checkPeriod(prev.from, prev.to);
    if (isError(prevCheck) || prevCheck.note) {
      result.previous_period = { ...prev, error: "outside_coverage", message: "Forrige periode ligger utenfor datagrunnlaget." };
    } else {
      const before = salesTotals(prev.from, prev.to);
      const change = changePct(total_nok, before.total_nok);
      result.previous_period = {
        ...prev,
        total_nok: before.total_nok,
        heat_pumps_sold: before.heat_pumps_sold,
        change_nok: total_nok - before.total_nok,
        change_pct: change,
        heat_pumps_change: heat_pumps_sold - before.heat_pumps_sold,
      };
      summary += ` (${pctText(change)} mot forrige periode)`;
    }
  }
  return { result, summary };
}

// ---------------------------------------------------------------------------
// get_campaigns
// ---------------------------------------------------------------------------
const GetCampaignsInput = z
  .object({
    from: DateString.describe("First day of the period, YYYY-MM-DD"),
    to: DateString.describe("Last day of the period (inclusive), YYYY-MM-DD"),
  })
  .strict();

function getCampaigns(input: z.infer<typeof GetCampaignsInput>) {
  const period = checkPeriod(input.from, input.to);
  if (isError(period)) return { result: period, summary: "Ingen data for perioden" };

  const { campaigns, leads, sales } = loadData();
  const active = campaigns.filter((c) => c.start_date <= period.to && c.end_date >= period.from);

  const rows = active.map((c) => {
    const campaignLeads = leads.filter((l) => l.campaign_id === c.id);
    const leadIds = new Set(campaignLeads.map((l) => l.id));
    const campaignSales = sales.filter((s) => s.lead_id && leadIds.has(s.lead_id));
    return {
      name: c.name,
      channel: c.channel,
      start_date: c.start_date,
      end_date: c.end_date,
      status: c.end_date < TODAY ? "avsluttet" : "pågår",
      spend_nok: c.spend_nok,
      leads: campaignLeads.length,
      sales: campaignSales.length,
      revenue_nok: campaignSales.reduce((sum, s) => sum + s.amount_nok, 0),
      conversion_pct: pct(campaignSales.length, campaignLeads.length),
      cost_per_lead_nok: campaignLeads.length ? Math.round(c.spend_nok / campaignLeads.length) : null,
      cost_per_sale_nok: campaignSales.length ? Math.round(c.spend_nok / campaignSales.length) : null,
    };
  });

  // Days in the period with no campaign running, merged into ranges.
  const gaps: { from: string; to: string; days: number }[] = [];
  for (let day = period.from; day <= period.to; day = addDays(day, 1)) {
    const running = campaigns.some((c) => c.start_date <= day && c.end_date >= day);
    if (running) continue;
    const last = gaps[gaps.length - 1];
    if (last && addDays(last.to, 1) === day) {
      last.to = day;
      last.days += 1;
    } else {
      gaps.push({ from: day, to: day, days: 1 });
    }
  }

  const best = rows.filter((r) => r.cost_per_sale_nok !== null).sort((a, b) => a.cost_per_sale_nok! - b.cost_per_sale_nok!);
  return {
    result: {
      period: { from: period.from, to: period.to },
      note: "Tallene for leads, salg og kostnad gjelder hele kampanjen. spend_nok er brukt beløp hittil.",
      campaigns: rows,
      lowest_cost_per_sale: best[0]?.name ?? null,
      highest_cost_per_sale: best[best.length - 1]?.name ?? null,
      periods_without_campaign: gaps,
      data_coverage: DATA_COVERAGE,
    },
    summary:
      `${rows.length} kampanje${rows.length === 1 ? "" : "r"} funnet` +
      (gaps.length ? `, ${gaps.reduce((s, g) => s + g.days, 0)} dager uten kampanje` : ""),
  };
}

// ---------------------------------------------------------------------------
// get_leads
// ---------------------------------------------------------------------------
const GetLeadsInput = z
  .object({
    from: DateString.optional().describe("Only leads created on or after this day. Default: start of the data"),
    to: DateString.optional().describe("Only leads created on or before this day. Default: end of the data"),
    status: z
      .enum(["ny", "kontaktet", "tilbud", "vunnet", "tapt", "åpen"])
      .optional()
      .describe("Filter by status. 'åpen' means ny, kontaktet or tilbud"),
    min_hours_since_last_contact: z
      .number()
      .min(0)
      .optional()
      .describe(
        "Only OPEN leads that have not been contacted for at least this many hours (counted from creation if never contacted). Use 48 to find leads that need follow-up",
      ),
  })
  .strict();

function firstResponseHours(lead: Lead): number | null {
  return lead.first_contact_at ? round1(hoursBetween(lead.created_at, lead.first_contact_at)) : null;
}

function getLeads(input: z.infer<typeof GetLeadsInput>) {
  const period = checkPeriod(input.from ?? DATA_COVERAGE.from, input.to ?? DATA_COVERAGE.to);
  if (isError(period)) return { result: period, summary: "Ingen data for perioden" };

  const { leads, campaigns } = loadData();
  const statuses: LeadStatus[] | null =
    input.status === "åpen" ? OPEN_STATUSES : input.status ? [input.status] : null;
  const onlyOpen = input.min_hours_since_last_contact !== undefined;

  const hoursSinceContact = (l: Lead) => Math.round(hoursBetween(l.last_contact_at ?? l.created_at, NOW));
  let selected = leads.filter((l) => inRange(l.created_at, period.from, period.to));
  if (statuses) selected = selected.filter((l) => statuses.includes(l.status));
  if (onlyOpen) {
    selected = selected.filter(
      (l) => OPEN_STATUSES.includes(l.status) && hoursSinceContact(l) >= input.min_hours_since_last_contact!,
    );
  }

  const countBy = (key: (l: Lead) => string) =>
    selected.reduce<Record<string, number>>((acc, l) => ({ ...acc, [key(l)]: (acc[key(l)] ?? 0) + 1 }), {});
  const responses = selected.map(firstResponseHours);
  const slow = responses.filter((h) => h === null || h > 48).length;
  const answered = responses.filter((h): h is number => h !== null).sort((a, b) => a - b);

  const rows = [...selected]
    .sort((a, b) => (onlyOpen ? hoursSinceContact(b) - hoursSinceContact(a) : b.created_at.localeCompare(a.created_at)))
    .slice(0, MAX_ROWS)
    .map((l) => ({
      name: getCustomerName(l.customer_id),
      product: l.product,
      status: l.status,
      source: l.source,
      campaign: campaigns.find((c) => c.id === l.campaign_id)?.name ?? null,
      created_at: l.created_at,
      first_response_hours: firstResponseHours(l),
      hours_since_last_contact: hoursSinceContact(l),
    }));

  return {
    result: {
      period: { from: period.from, to: period.to },
      filters: { status: input.status ?? null, min_hours_since_last_contact: input.min_hours_since_last_contact ?? null },
      count: selected.length,
      by_status: countBy((l) => l.status),
      by_source: countBy((l) => l.source),
      first_response: {
        within_48h: selected.length - slow,
        over_48h_or_never: slow,
        median_hours: answered.length ? answered[Math.floor(answered.length / 2)] : null,
      },
      rows,
      ...(selected.length > MAX_ROWS ? { truncated: true } : {}),
      ...(period.note ? { note: period.note } : {}),
      now: NOW,
      data_coverage: DATA_COVERAGE,
    },
    summary: onlyOpen
      ? `${selected.length} leads funnet`
      : `${selected.length} leads, ${slow} fikk svar etter mer enn 48 t eller aldri`,
  };
}

// ---------------------------------------------------------------------------
// get_inquiries
// ---------------------------------------------------------------------------
const TOPICS = ["pris og finansiering", "installasjon", "service og vedlikehold", "feil og reparasjon", "strømsparing", "annet"] as const;

const GetInquiriesInput = z
  .object({
    from: DateString.describe("First day of the period, YYYY-MM-DD"),
    to: DateString.describe("Last day of the period (inclusive), YYYY-MM-DD"),
    topic: z.enum(TOPICS).optional().describe("Only inquiries about this topic"),
  })
  .strict();

function getInquiries(input: z.infer<typeof GetInquiriesInput>) {
  const period = checkPeriod(input.from, input.to);
  if (isError(period)) return { result: period, summary: "Ingen data for perioden" };

  let selected = loadData().inquiries.filter((i) => inRange(i.received_at, period.from, period.to));
  if (input.topic) selected = selected.filter((i) => i.topic === input.topic);

  const counts = new Map<string, number>();
  for (const i of selected) counts.set(i.topic, (counts.get(i.topic) ?? 0) + 1);
  const byTopic = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([topic, count]) => ({ topic, count, pct: pct(count, selected.length) }));

  return {
    result: {
      period: { from: period.from, to: period.to },
      count: selected.length,
      unhandled: selected.filter((i) => !i.handled).length,
      by_topic: byTopic,
      examples: [...selected]
        .sort((a, b) => b.received_at.localeCompare(a.received_at))
        .slice(0, 10)
        .map(({ received_at, customer_name, channel, topic, message, handled }) => ({
          received_at,
          customer_name,
          channel,
          topic,
          message,
          handled,
        })),
      ...(period.note ? { note: period.note } : {}),
      data_coverage: DATA_COVERAGE,
    },
    summary: byTopic.length
      ? `${selected.length} henvendelser, flest om «${byTopic[0].topic}»`
      : `${selected.length} henvendelser`,
  };
}

// ---------------------------------------------------------------------------
// Registry: definitions sent to Claude + the code that runs each tool
// ---------------------------------------------------------------------------
type ToolSpec = {
  description: string;
  schema: z.ZodType;
  run: (input: never) => { result: object; summary: string };
  label: (input: never) => string;
};

const TOOLS: Record<string, ToolSpec> = {
  get_sales: {
    description:
      "Revenue for a period, split by month, ISO week or product. Returns totals, counts, heat pumps sold, and changes already computed. Set compare_to_previous_period to compare with the period just before.",
    schema: GetSalesInput,
    run: getSales,
    label: (i: z.infer<typeof GetSalesInput>) => `Salg, ${periodLabel(i.from, i.to)}`,
  },
  get_campaigns: {
    description:
      "Marketing campaigns running in a period, with spend, leads, sales, revenue, conversion and cost per sale for each, plus the date ranges in the period when NO campaign was running.",
    schema: GetCampaignsInput,
    run: getCampaigns,
    label: (i: z.infer<typeof GetCampaignsInput>) => `Kampanjer, ${periodLabel(i.from, i.to)}`,
  },
  get_leads: {
    description:
      "Sales leads (potential customers) created in a period: counts by status and source, how fast they got a first response, and up to 25 leads with name and contact history. Use min_hours_since_last_contact to find open leads that need follow-up.",
    schema: GetLeadsInput,
    run: getLeads,
    label: (i: z.infer<typeof GetLeadsInput>) =>
      i.min_hours_since_last_contact !== undefined
        ? `Åpne leads uten kontakt på ${i.min_hours_since_last_contact}+ timer`
        : `Leads, ${periodLabel(i.from ?? DATA_COVERAGE.from, i.to ?? DATA_COVERAGE.to)}`,
  },
  get_inquiries: {
    description:
      "Customer inquiries (email, contact form, chat) received in a period: count, topics ranked with share in %, how many are unhandled, and up to 10 recent example messages.",
    schema: GetInquiriesInput,
    run: getInquiries,
    label: (i: z.infer<typeof GetInquiriesInput>) => `Kundehenvendelser, ${periodLabel(i.from, i.to)}`,
  },
};

function toInputSchema(schema: z.ZodType): BetaTool["input_schema"] {
  const { $schema, ...jsonSchema } = z.toJSONSchema(schema) as Record<string, unknown>;
  void $schema;
  return jsonSchema as BetaTool["input_schema"];
}

/** Tool definitions in the format the Claude API expects. */
export const toolDefinitions: BetaTool[] = Object.entries(TOOLS).map(([name, spec]) => ({
  name,
  description: spec.description,
  input_schema: toInputSchema(spec.schema),
  // Stream tool inputs as they are generated. The API then doesn't validate
  // them, which is fine: executeTool() validates every input with zod.
  eager_input_streaming: true,
}));

export type ToolOutcome =
  | { ok: true; label: string; summary: string; result: object }
  | { ok: false; label: string; summary: string; error: string };

/** Validates the input Claude sent and runs the tool. Never throws. */
export function executeTool(name: string, input: unknown): ToolOutcome {
  const spec = TOOLS[name];
  if (!spec) return { ok: false, label: name, summary: "Ukjent verktøy", error: `Unknown tool: ${name}` };

  const parsed = spec.schema.safeParse(input);
  if (!parsed.success) {
    const error = `Invalid input: ${parsed.error.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`).join("; ")}`;
    return { ok: false, label: name, summary: "Ugyldig input, prøver igjen", error };
  }
  const label = spec.label(parsed.data as never);
  try {
    const { result, summary } = spec.run(parsed.data as never);
    return { ok: true, label, summary, result };
  } catch (err) {
    return { ok: false, label, summary: "Feil ved henting av data", error: err instanceof Error ? err.message : String(err) };
  }
}

/** A readable label for a tool call before its input is validated (for the UI). */
export function toolLabel(name: string, input: unknown): string {
  const spec = TOOLS[name];
  const parsed = spec?.schema.safeParse(input);
  return spec && parsed?.success ? spec.label(parsed.data as never) : name;
}

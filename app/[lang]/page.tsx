// Front page: the company's key numbers, with shortcuts into the two agents.
//
// The numbers come from the SAME tools the analysis agent uses (executeTool), so
// the dashboard and the agent can never disagree. No AI is called here: the page
// is built once at deploy time and costs nothing to show.

import Link from "next/link";
import { notFound } from "next/navigation";
import { AskCard, CampaignTable, KpiCard, Panel, askHref } from "@/components/dashboard";
import { GrowthBrief } from "@/components/growth-brief";
import { RevenueChart } from "@/components/revenue-chart";
import { executeTool } from "@/lib/agent/tools";
import { DATA_COVERAGE } from "@/lib/data";
import { MONTHS, TEXT, isLang, localePath, money, signedPct } from "@/lib/i18n";

type SalesRow = { key: string; label: string; revenue_nok: number };
type Sales = {
  total_nok: number;
  heat_pumps_sold: number;
  rows: SalesRow[];
  previous_period?: { change_pct: number | null; heat_pumps_change: number };
};
type Campaign = { name: string; channel: string; status: string; spend_nok: number; sales: number; cost_per_sale_nok: number | null };
type Campaigns = { campaigns: Campaign[]; lowest_cost_per_sale: string | null; periods_without_campaign: { from: string; to: string }[] };

/** Runs a tool and returns its result. The data is generated, so a failure is a bug: fail the build loudly. */
function tool<T>(name: string, input: object): T {
  const outcome = executeTool(name, input);
  if (!outcome.ok) throw new Error(`${name} failed: ${outcome.error}`);
  return outcome.result as T;
}

const signed = (n: number) => (n > 0 ? `+${n}` : String(n)).replace("-", "−");

export default async function Home({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const t = TEXT[lang];
  const d = t.dashboard;
  const nok = (n: number) => money(n, lang);

  const lastMonth = { from: "2026-11-01", to: DATA_COVERAGE.to };

  const months = tool<Sales>("get_sales", { ...DATA_COVERAGE, group_by: "month" });
  const november = tool<Sales>("get_sales", { ...lastMonth, group_by: "month", compare_to_previous_period: true });
  const campaigns = tool<Campaigns>("get_campaigns", DATA_COVERAGE);
  const staleLeads = tool<{ count: number }>("get_leads", { status: "åpen", min_hours_since_last_contact: 48 });
  const inquiries = tool<{ unhandled: number }>("get_inquiries", lastMonth);

  // Mark months that had no campaign at all, so the October dip explains itself.
  const wholeMonthsWithoutCampaign = new Set(
    campaigns.periods_without_campaign
      .filter((p) => p.from.endsWith("-01") && Number(p.to.slice(8)) >= 28)
      .map((p) => p.from.slice(0, 7)),
  );
  const bars = months.rows.map((row) => ({
    label: MONTHS[lang][Number(row.key.slice(5, 7)) - 1].slice(0, 3),
    value: row.revenue_nok,
    note: wholeMonthsWithoutCampaign.has(row.key) ? d.noCampaign : undefined,
  }));

  const change = november.previous_period;

  return (
    <div className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">
      <h1 className="text-xl font-semibold tracking-tight">{d.title}</h1>
      <p className="mt-1 text-sm text-zinc-600">{d.intro}</p>

      <div className="mt-5">
        <GrowthBrief lang={lang} leadsHref={askHref(lang, t.questions.leads)} />
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard
          title={d.revenue}
          value={nok(november.total_nok)}
          detail={change?.change_pct != null ? d.fromOctober(signedPct(change.change_pct, lang)) : undefined}
        />
        <KpiCard
          title={d.pumps}
          value={String(november.heat_pumps_sold)}
          detail={change ? d.fromOctober(signed(change.heat_pumps_change)) : undefined}
        />
        <KpiCard
          title={d.leads}
          value={String(staleLeads.count)}
          detail={d.leadsDetail}
          href={askHref(lang, t.questions.leads)}
          linkText={d.leadsLink}
          attention={staleLeads.count > 0}
        />
        <KpiCard
          title={d.inquiries}
          value={String(inquiries.unhandled)}
          detail={d.inquiriesDetail}
          href={localePath(lang, "/innboks")}
          linkText={d.inquiriesLink}
          attention={inquiries.unhandled > 0}
        />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div>
          <Panel title={d.chartTitle}>
            <RevenueChart bars={bars} label={d.chartLabel} format={nok} />
            <p className="mt-4 text-sm text-zinc-600">
              {d.totals(nok(months.total_nok), months.heat_pumps_sold)}{" "}
              <Link href={askHref(lang, t.questions.october)} className="font-medium text-emerald-700 hover:text-emerald-900">
                {d.whyOctober} →
              </Link>
            </p>
          </Panel>
        </div>
        <div>
          <Panel title={d.campaigns}>
            <CampaignTable
              headings={d.table}
              rows={campaigns.campaigns.map((c) => ({
                name: c.name,
                channel: c.channel === "google" ? "Google" : "Facebook",
                status: d.campaignStatus[c.status] ?? c.status,
                spend: nok(c.spend_nok),
                sales: c.sales,
                costPerSale: c.cost_per_sale_nok === null ? "–" : nok(c.cost_per_sale_nok),
                best: c.name === campaigns.lowest_cost_per_sale,
              }))}
            />
          </Panel>
        </div>
      </div>

      <h2 className="mt-8 font-semibold tracking-tight">{d.askTitle}</h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <AskCard href={askHref(lang, t.questions.campaign)} title={t.questions.campaign} text={d.askCampaign} />
        <AskCard href={askHref(lang, t.questions.topics)} title={t.questions.topics} text={d.askTopics} />
        <AskCard href={localePath(lang, "/innboks")} title={d.askInbox.title} text={d.askInbox.text} />
      </div>
    </div>
  );
}

// Front page: the company's key numbers, with shortcuts into the two agents.
//
// The numbers come from the SAME tools the analysis agent uses (executeTool), so
// the dashboard and the agent can never disagree. No AI is called here: the page
// is built once at deploy time and costs nothing to show.

import Link from "next/link";
import { AskCard, CampaignTable, KpiCard, Panel, askHref } from "@/components/dashboard";
import { GrowthBrief } from "@/components/growth-brief";
import { RevenueChart } from "@/components/revenue-chart";
import { executeTool, nok } from "@/lib/agent/tools";
import { DATA_COVERAGE } from "@/lib/data";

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

const signed = (n: number) => (n > 0 ? `+${n}` : String(n)).replace(".", ",").replace("-", "−");
const shortMonth = (label: string) => label.slice(0, 3);

const LEADS_QUESTION = "Hvilke kunder bør vi følge opp denne uken?";

export default function Home() {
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
    label: shortMonth(row.label),
    value: row.revenue_nok,
    note: wholeMonthsWithoutCampaign.has(row.key) ? "Ingen kampanje" : undefined,
  }));

  const change = november.previous_period;

  return (
    <div className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">
      <h1 className="text-xl font-semibold tracking-tight">Oversikt</h1>
      <p className="mt-1 text-sm text-zinc-600">
        Romsdal Varme AS · tall per 30. november 2026. Alle tall er fiktive demodata og hentes med de samme verktøyene
        som AI-agentene bruker.
      </p>

      <div className="mt-5">
        <GrowthBrief leadsHref={askHref(LEADS_QUESTION)} />
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard
          title="Omsetning november"
          value={nok(november.total_nok)}
          detail={change?.change_pct != null ? `${signed(change.change_pct)} % fra oktober` : undefined}
        />
        <KpiCard
          title="Varmepumper solgt i november"
          value={String(november.heat_pumps_sold)}
          detail={change ? `${signed(change.heat_pumps_change)} fra oktober` : undefined}
        />
        <KpiCard
          title="Leads uten oppfølging"
          value={String(staleLeads.count)}
          detail="Åpne, ingen kontakt på 48+ timer"
          href={askHref(LEADS_QUESTION)}
          linkText="Hvem bør vi ringe?"
          attention={staleLeads.count > 0}
        />
        <KpiCard
          title="Ubesvarte henvendelser"
          value={String(inquiries.unhandled)}
          detail="Fra kunder i november"
          href="/innboks"
          linkText="Lag svarutkast"
          attention={inquiries.unhandled > 0}
        />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div>
          <Panel title="Omsetning per måned, juni–november 2026">
            <RevenueChart bars={bars} />
            <p className="mt-4 text-sm text-zinc-600">
              Totalt {nok(months.total_nok)} og {months.heat_pumps_sold} varmepumper.{" "}
              <Link href={askHref("Hvorfor falt salget i oktober?")} className="font-medium text-emerald-700 hover:text-emerald-900">
                Hvorfor falt oktober? Spør analyseagenten →
              </Link>
            </p>
          </Panel>
        </div>
        <div>
          <Panel title="Kampanjer">
            <CampaignTable
              rows={campaigns.campaigns.map((c) => ({
                name: c.name,
                channel: c.channel === "google" ? "Google" : "Facebook",
                status: c.status,
                spend: nok(c.spend_nok),
                sales: c.sales,
                costPerSale: c.cost_per_sale_nok === null ? "–" : nok(c.cost_per_sale_nok),
                best: c.name === campaigns.lowest_cost_per_sale,
              }))}
            />
          </Panel>
        </div>
      </div>

      <h2 className="mt-8 font-semibold tracking-tight">Spør agentene</h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <AskCard
          href={askHref("Hvilken kampanje gir best avkastning?")}
          title="Hvilken kampanje gir best avkastning?"
          text="Analyseagenten sammenligner kostnad per salg og konvertering."
        />
        <AskCard
          href={askHref("Hva spør kundene oss mest om?")}
          title="Hva spør kundene oss mest om?"
          text="Analyseagenten går gjennom henvendelsene og finner mønstrene."
        />
        <AskCard
          href="/innboks"
          title="Svar på henvendelser"
          text="Henvendelsesagenten lager svarutkast. Du godkjenner før noe sendes."
        />
      </div>
    </div>
  );
}

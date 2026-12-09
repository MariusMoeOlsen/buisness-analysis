// Generates the fictional demo data for Romsdal Varme AS as CSV files in data/.
//
// The data is random-looking but fully deterministic (fixed seed), and a set of
// facts is planted on purpose so the analysis agent has something real to find
// and the test questions have known answers. After writing the files, the script
// reads them back through the real tools and asserts every planted fact.
//
// Run: npm run seed

import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import Papa from "papaparse";
import { DATA_DIR, NOW, clearDataCache, type Campaign, type Customer, type Inquiry, type Lead, type Sale } from "../lib/data";
import { addDays, addHours, hoursBetween, lastDayOfMonth } from "../lib/dates";
import { checkPlantedFacts } from "./planted-facts";

// ---------------------------------------------------------------------------
// Deterministic random numbers
// ---------------------------------------------------------------------------
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20261130);
const int = (min: number, max: number) => min + Math.floor(rand() * (max - min + 1));
const pick = <T,>(items: readonly T[]): T => items[Math.floor(rand() * items.length)];
function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
const at = (date: string, hour: number, minute = int(0, 11) * 5) =>
  `${date}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
const dayOf = (month: string, day: number) => `${month}-${String(day).padStart(2, "0")}`;

// ---------------------------------------------------------------------------
// The planted facts. These are the numbers the agent should find.
// ---------------------------------------------------------------------------
const MONTHS = ["2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"] as const;
type Month = (typeof MONTHS)[number];

const REVENUE: Record<Month, number> = {
  "2026-06": 455_000,
  "2026-07": 398_000,
  "2026-08": 471_000,
  "2026-09": 512_000,
  "2026-10": 371_000,
  "2026-11": 482_500,
};
const HEAT_PUMPS_SOLD: Record<Month, number> = {
  "2026-06": 15,
  "2026-07": 12,
  "2026-08": 16,
  "2026-09": 21,
  "2026-10": 13,
  "2026-11": 17,
};
const NEW_LEADS: Record<Month, number> = {
  "2026-06": 34,
  "2026-07": 28,
  "2026-08": 41,
  "2026-09": 52,
  "2026-10": 23,
  "2026-11": 47,
};
/** Leads whose first contact came after more than 48 hours, or never. */
const SLOW_RESPONSE: Record<Month, number> = {
  "2026-06": 2,
  "2026-07": 3,
  "2026-08": 2,
  "2026-09": 2,
  "2026-10": 9,
  "2026-11": 4,
};
const INQUIRIES: Record<Month, number> = {
  "2026-06": 31,
  "2026-07": 27,
  "2026-08": 36,
  "2026-09": 42,
  "2026-10": 33,
  "2026-11": 50,
};
const STALE_OPEN_LEADS = 7; // open leads with no contact for more than 48 h on 30 Nov

const CAMPAIGNS: Campaign[] = [
  { id: "K1", name: "Sommerservice", channel: "facebook", start_date: "2026-06-01", end_date: "2026-07-31", spend_nok: 15_000 },
  { id: "K2", name: "Høsttilbud varmepumpe", channel: "facebook", start_date: "2026-08-15", end_date: "2026-09-30", spend_nok: 38_000 },
  { id: "K3", name: "Vinterklar", channel: "google", start_date: "2026-11-01", end_date: "2026-12-31", spend_nok: 24_000 },
];
/** Total leads per campaign and month (won leads included). */
const CAMPAIGN_LEADS: { campaign: string; month: Month; count: number }[] = [
  { campaign: "K1", month: "2026-06", count: 10 },
  { campaign: "K1", month: "2026-07", count: 8 },
  { campaign: "K2", month: "2026-08", count: 16 },
  { campaign: "K2", month: "2026-09", count: 30 },
  { campaign: "K3", month: "2026-11", count: 28 },
];
/** Sales that came from each campaign, by the month the sale happened. */
const CAMPAIGN_SALES: { campaign: string; month: Month; count: number; product: Sale["product"] }[] = [
  { campaign: "K1", month: "2026-06", count: 2, product: "service" },
  { campaign: "K1", month: "2026-07", count: 1, product: "service" },
  { campaign: "K2", month: "2026-08", count: 4, product: "varmepumpe" },
  { campaign: "K2", month: "2026-09", count: 9, product: "varmepumpe" },
  { campaign: "K2", month: "2026-10", count: 1, product: "varmepumpe" },
  { campaign: "K3", month: "2026-11", count: 12, product: "varmepumpe" },
];

// ---------------------------------------------------------------------------
// Names and places
// ---------------------------------------------------------------------------
const FIRST = ["Ola", "Kari", "Per", "Ingrid", "Lars", "Silje", "Knut", "Marit", "Eirik", "Hanne", "Tor", "Anne", "Jon", "Liv", "Arne", "Siri", "Odd", "Tone", "Geir", "Randi", "Magnus", "Nora", "Sindre", "Ida", "Bjørn", "Hilde", "Even", "Maren", "Stian", "Elin"];
const LAST = ["Hansen", "Johansen", "Olsen", "Larsen", "Andersen", "Pedersen", "Nilsen", "Kristiansen", "Jensen", "Karlsen", "Bjerke", "Aas", "Rindal", "Sæter", "Hoem", "Bolli", "Gjendem", "Moen", "Røsberg", "Eide", "Stavik", "Ulvestad", "Sandvik", "Bakke", "Lervik"];
const COMPANIES = ["Molde Bygg AS", "Fræna Regnskap AS", "Bud Fiskemottak AS", "Romsdal Eiendom AS", "Aukra Barnehage AS", "Kleive Verksted AS", "Hustad Gårdsbutikk AS", "Vestnes Tannlegesenter AS", "Elnesvågen Frisør AS", "Rauma Hytteservice AS"];
const MUNICIPALITIES = ["Molde", "Molde", "Molde", "Hustadvika", "Aukra", "Gjemnes", "Vestnes", "Rauma"];
const HEAT_PUMP_MODELS = ["varmepumpe luft-luft", "varmepumpe luft-luft", "varmepumpe luft-vann", "varmepumpe bergvarme"];

const customers: Customer[] = [];
function newCustomer(createdAt: string): Customer {
  const isBusiness = rand() < 0.12;
  const customer: Customer = {
    id: `C${String(customers.length + 1).padStart(4, "0")}`,
    name: isBusiness ? pick(COMPANIES) : `${pick(FIRST)} ${pick(LAST)}`,
    type: isBusiness ? "bedrift" : "privat",
    municipality: pick(MUNICIPALITIES),
    created_at: createdAt.slice(0, 10),
  };
  customers.push(customer);
  return customer;
}

// ---------------------------------------------------------------------------
// Sales
// ---------------------------------------------------------------------------
type DraftSale = Omit<Sale, "id" | "customer_id" | "lead_id"> & { campaign: string | null };
const draftSales: DraftSale[] = [];

for (const month of MONTHS) {
  const lastDay = Number(lastDayOfMonth(month).slice(8));
  const campaignRows = CAMPAIGN_SALES.filter((c) => c.month === month);
  const campaignHeatPumps = campaignRows.filter((c) => c.product === "varmepumpe").reduce((s, c) => s + c.count, 0);

  // Draw heat pump prices until there is a sensible amount left for service work.
  let heatPumps: DraftSale[] = [];
  for (let attempt = 0; attempt < 200; attempt++) {
    heatPumps = [];
    for (let i = 0; i < HEAT_PUMPS_SOLD[month]; i++) {
      const fromCampaign = i < campaignHeatPumps ? campaignRows.find((c) => c.product === "varmepumpe")!.campaign : null;
      // Campaign sales happen while (or just after) the campaign runs.
      let day = int(1, lastDay);
      if (fromCampaign === "K2" && month === "2026-08") day = int(22, 31);
      if (fromCampaign === "K2" && month === "2026-10") day = int(2, 6);
      if (fromCampaign === "K3") day = int(8, 28);
      heatPumps.push({ product: "varmepumpe", amount_nok: int(36, 52) * 500, date: dayOf(month, day), campaign: fromCampaign });
    }
    const left = REVENUE[month] - heatPumps.reduce((s, x) => s + x.amount_nok, 0);
    if (left >= 30_000) break;
  }
  draftSales.push(...heatPumps);

  let remaining = REVENUE[month] - heatPumps.reduce((s, x) => s + x.amount_nok, 0);
  for (const row of campaignRows.filter((c) => c.product === "service")) {
    for (let i = 0; i < row.count; i++) {
      draftSales.push({ product: "service", amount_nok: 2_500, date: dayOf(month, int(10, lastDay)), campaign: row.campaign });
      remaining -= 2_500;
    }
  }
  // Fill the rest of the month's revenue with service, repairs and accessories.
  while (remaining > 8_000) {
    const kind = pick(["service", "service", "reparasjon", "tilbehør"] as const);
    const amount = kind === "service" ? 2_500 : kind === "reparasjon" ? int(35, 60) * 100 : int(8, 25) * 100;
    draftSales.push({ product: kind, amount_nok: amount, date: dayOf(month, int(1, lastDay)), campaign: null });
    remaining -= amount;
  }
  draftSales.push({ product: "reparasjon", amount_nok: remaining, date: dayOf(month, int(1, lastDay)), campaign: null });
}

// ---------------------------------------------------------------------------
// Leads
// ---------------------------------------------------------------------------
type DraftLead = Omit<Lead, "id" | "customer_id"> & { customer: Customer; won: boolean; sale?: DraftSale };
const draftLeads: DraftLead[] = [];
const campaignById = new Map(CAMPAIGNS.map((c) => [c.id, c]));

// 1) Won leads, created a few days before the sale they led to.
for (const sale of draftSales) {
  const linkNonCampaign = sale.product === "varmepumpe" && !sale.campaign && rand() < 0.5;
  if (!sale.campaign && !linkNonCampaign) continue;

  let created: string;
  if (sale.campaign) {
    const campaign = campaignById.get(sale.campaign)!;
    const latest = sale.date < campaign.end_date ? addDays(sale.date, -3) : campaign.end_date;
    const span = Math.max(0, hoursBetween(campaign.start_date, latest) / 24);
    created = addDays(latest, -int(0, Math.min(10, Math.floor(span))));
  } else {
    created = addDays(sale.date, -int(4, 14));
    if (created < "2026-06-01") created = "2026-06-01";
  }
  const createdAt = at(created, int(8, 20));
  const firstContact = addHours(createdAt, int(1, 20));
  const customer = newCustomer(createdAt);
  draftLeads.push({
    customer,
    source: sale.campaign ? (campaignById.get(sale.campaign)!.channel as Lead["source"]) : pick(["nettside", "anbefaling"] as const),
    campaign_id: sale.campaign,
    product: sale.product === "varmepumpe" ? pick(HEAT_PUMP_MODELS) : "serviceavtale",
    status: "vunnet",
    created_at: createdAt,
    first_contact_at: firstContact,
    last_contact_at: `${sale.date}T12:00` > firstContact ? `${sale.date}T12:00` : firstContact,
    won: true,
    sale,
  });
}

// 2) Campaign leads that did not buy, up to each campaign's lead total.
for (const { campaign, month, count } of CAMPAIGN_LEADS) {
  const c = campaignById.get(campaign)!;
  const existing = draftLeads.filter((l) => l.campaign_id === campaign && l.created_at.startsWith(month)).length;
  const from = c.start_date > `${month}-01` ? c.start_date : `${month}-01`;
  const monthEnd = month === "2026-11" ? "2026-11-29" : lastDayOfMonth(month);
  const to = c.end_date < monthEnd ? c.end_date : monthEnd;
  const days = Math.round(hoursBetween(from, to) / 24);
  for (let i = existing; i < count; i++) {
    const createdAt = at(addDays(from, int(0, days)), int(7, 21));
    draftLeads.push({
      customer: newCustomer(createdAt),
      source: c.channel as Lead["source"],
      campaign_id: campaign,
      product: campaign === "K1" ? "serviceavtale" : pick(HEAT_PUMP_MODELS),
      status: "tapt",
      created_at: createdAt,
      first_contact_at: null,
      last_contact_at: null,
      won: false,
    });
  }
}

// 3) Other leads (website, referrals, organic social) up to each month's total.
for (const month of MONTHS) {
  const existing = draftLeads.filter((l) => l.created_at.startsWith(month)).length;
  if (existing > NEW_LEADS[month]) throw new Error(`Too many leads in ${month}: ${existing}`);
  const lastDay = month === "2026-11" ? 29 : Number(lastDayOfMonth(month).slice(8));
  for (let i = existing; i < NEW_LEADS[month]; i++) {
    const createdAt = at(dayOf(month, int(1, lastDay)), int(7, 21));
    draftLeads.push({
      customer: newCustomer(createdAt),
      source: pick(["nettside", "nettside", "anbefaling", "facebook"] as const),
      campaign_id: null,
      product: pick([...HEAT_PUMP_MODELS, "service", "reparasjon"]),
      status: "tapt",
      created_at: createdAt,
      first_contact_at: null,
      last_contact_at: null,
      won: false,
    });
  }
}

// 4) Response times and statuses for leads that did not buy.
function contactFast(lead: DraftLead, latest = NOW) {
  const first = addHours(lead.created_at, int(1, 30));
  lead.first_contact_at = first < latest ? first : addHours(lead.created_at, 1);
  const last = addHours(lead.first_contact_at, int(0, 10) * 24);
  lead.last_contact_at = last < latest ? last : lead.first_contact_at;
}

for (const month of MONTHS) {
  const open = shuffle(draftLeads.filter((l) => !l.won && l.created_at.startsWith(month)));

  if (month !== "2026-11") {
    // Older leads are all closed. The slow ones were contacted late, or never.
    open.forEach((lead, i) => {
      lead.status = "tapt";
      if (i < SLOW_RESPONSE[month]) {
        if (rand() < 0.5) {
          lead.first_contact_at = null;
          lead.last_contact_at = null;
        } else {
          lead.first_contact_at = addHours(lead.created_at, int(55, 140));
          lead.last_contact_at = lead.first_contact_at;
        }
      } else {
        contactFast(lead);
      }
    });
    continue;
  }

  // November: the open pipeline. Seven leads have gone quiet for more than 48 h.
  const staleCandidates = open.filter((l) => l.created_at < "2026-11-26");
  const neverContacted = staleCandidates.slice(0, SLOW_RESPONSE[month]);
  const goneQuiet = staleCandidates.slice(SLOW_RESPONSE[month], STALE_OPEN_LEADS);
  const stale = new Set([...neverContacted, ...goneQuiet]);

  for (const lead of neverContacted) {
    lead.status = "ny";
    lead.first_contact_at = null;
    lead.last_contact_at = null;
  }
  for (const lead of goneQuiet) {
    lead.status = pick(["kontaktet", "tilbud"] as const);
    lead.first_contact_at = addHours(lead.created_at, int(2, 20));
    const quietSince = addHours(NOW, -int(60, 140));
    lead.last_contact_at = quietSince > lead.first_contact_at ? quietSince : lead.first_contact_at;
  }
  const rest = open.filter((l) => !stale.has(l));
  rest.forEach((lead, i) => {
    if (i < 3 && lead.created_at < "2026-11-15") {
      lead.status = "tapt";
      contactFast(lead);
      return;
    }
    lead.status = pick(["kontaktet", "kontaktet", "tilbud"] as const);
    lead.first_contact_at = addHours(lead.created_at, int(1, 12));
    if (lead.first_contact_at > addHours(NOW, -1)) lead.first_contact_at = addHours(lead.created_at, 1);
    // Active leads were contacted within the last 40 hours.
    const recent = addHours(NOW, -int(2, 40));
    lead.last_contact_at = recent > lead.first_contact_at ? recent : lead.first_contact_at;
  });
}

// ---------------------------------------------------------------------------
// Final rows (sorted by date, with ids)
// ---------------------------------------------------------------------------
draftLeads.sort((a, b) => a.created_at.localeCompare(b.created_at));
const leads: Lead[] = draftLeads.map((l, i) => ({
  id: `L${String(i + 1).padStart(4, "0")}`,
  customer_id: l.customer.id,
  source: l.source,
  campaign_id: l.campaign_id,
  product: l.product,
  status: l.status,
  created_at: l.created_at,
  first_contact_at: l.first_contact_at,
  last_contact_at: l.last_contact_at,
}));
const leadIdBySale = new Map<DraftSale, { leadId: string; customerId: string }>();
draftLeads.forEach((l, i) => l.sale && leadIdBySale.set(l.sale, { leadId: leads[i].id, customerId: l.customer.id }));

draftSales.sort((a, b) => a.date.localeCompare(b.date));
const sales: Sale[] = draftSales.map((s, i) => {
  const link = leadIdBySale.get(s);
  const existing = customers.filter((c) => c.created_at < s.date);
  const customerId =
    link?.customerId ?? (existing.length > 0 && rand() < 0.4 ? pick(existing).id : newCustomer(at(s.date, 10)).id);
  return {
    id: `S${String(i + 1).padStart(4, "0")}`,
    customer_id: customerId,
    lead_id: link?.leadId ?? null,
    product: s.product,
    amount_nok: s.amount_nok,
    date: s.date,
  };
});

// ---------------------------------------------------------------------------
// Customer inquiries
// ---------------------------------------------------------------------------
const TOPICS = ["pris og finansiering", "installasjon", "service og vedlikehold", "feil og reparasjon", "strømsparing", "annet"] as const;
const MESSAGES: Record<(typeof TOPICS)[number], string[]> = {
  "pris og finansiering": [
    "Hva koster en luft-luft varmepumpe ferdig montert?",
    "Tilbyr dere delbetaling eller finansiering?",
    "Kan jeg få Enova-støtte hvis jeg kjøper luft-vann hos dere?",
    "Har dere noe tilbud på varmepumper nå før vinteren?",
    "Hva er prisforskjellen på bergvarme og luft-vann?",
  ],
  installasjon: [
    "Hvor lang ventetid er det på montering i Molde?",
    "Kan dere montere utedelen på baksiden av huset?",
    "Må jeg være hjemme når dere installerer?",
  ],
  "service og vedlikehold": [
    "Varmepumpen trenger service, når har dere ledig tid?",
    "Hva er inkludert i en serviceavtale?",
    "Hvor ofte bør filteret byttes?",
  ],
  "feil og reparasjon": [
    "Varmepumpen viser feilkode E5 og blåser kald luft.",
    "Det drypper vann fra innedelen, hva gjør jeg?",
    "Utedelen lager mye støy etter siste kuldeperiode.",
  ],
  strømsparing: [
    "Hvor mye kan jeg spare på strømmen med en varmepumpe?",
    "Hvilken temperatur bør jeg ha for å spare mest strøm?",
  ],
  annet: ["Har dere ledige stillinger som montør?", "Kan dere sende faktura på e-post i stedet?"],
};

function topicCounts(month: Month): Record<string, number> {
  if (month === "2026-11") {
    return { "pris og finansiering": 16, installasjon: 10, "service og vedlikehold": 9, "feil og reparasjon": 7, strømsparing: 5, annet: 3 };
  }
  // "pris og finansiering" is the most common topic every month.
  const total = INQUIRIES[month];
  const price = Math.ceil(total * 0.3);
  const counts: Record<string, number> = Object.fromEntries(TOPICS.map((t) => [t, 0]));
  counts["pris og finansiering"] = price;
  const others = TOPICS.filter((t) => t !== "pris og finansiering");
  for (let i = price; i < total; ) {
    const t = pick(others);
    if (counts[t] < price - 1) {
      counts[t]++;
      i++;
    }
  }
  return counts;
}

const inquiries: Inquiry[] = [];
for (const month of MONTHS) {
  const lastDay = Number(lastDayOfMonth(month).slice(8));
  const rows: Omit<Inquiry, "id">[] = [];
  for (const [topic, count] of Object.entries(topicCounts(month))) {
    for (let i = 0; i < count; i++) {
      const receivedAt = at(dayOf(month, int(1, lastDay)), int(7, 22));
      rows.push({
        customer_name: `${pick(FIRST)} ${pick(LAST)}`,
        channel: pick(["epost", "skjema", "skjema", "chat"] as const),
        topic,
        message: pick(MESSAGES[topic as (typeof TOPICS)[number]]),
        received_at: receivedAt > NOW ? addHours(NOW, -int(1, 6)) : receivedAt,
        handled: month === "2026-11" ? receivedAt < "2026-11-24" || rand() < 0.3 : true,
      });
    }
  }
  rows.sort((a, b) => a.received_at.localeCompare(b.received_at));
  for (const row of rows) inquiries.push({ id: `H${String(inquiries.length + 1).padStart(4, "0")}`, ...row });
}

// ---------------------------------------------------------------------------
// Write the files
// ---------------------------------------------------------------------------
mkdirSync(DATA_DIR, { recursive: true });
function writeCsv(file: string, rows: object[]) {
  const csv = Papa.unparse(
    rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v ?? ""]))),
    { newline: "\n" }, // same line endings on every OS, so regenerating gives no git diff
  );
  writeFileSync(path.join(DATA_DIR, file), csv + "\n", "utf8");
  console.log(`  ${file.padEnd(16)} ${rows.length} rows`);
}
console.log("Writing data/");
writeCsv("customers.csv", [...customers].sort((a, b) => a.id.localeCompare(b.id)));
writeCsv("leads.csv", leads);
writeCsv("sales.csv", sales);
writeCsv("campaigns.csv", CAMPAIGNS);
writeCsv("inquiries.csv", inquiries);

// ---------------------------------------------------------------------------
// Check the planted facts through the real tools
// ---------------------------------------------------------------------------
clearDataCache();
const failures = checkPlantedFacts();
if (failures.length > 0) {
  console.error("\nPlanted facts that do NOT hold:");
  for (const f of failures) console.error(`  ✗ ${f}`);
  process.exit(1);
}
console.log("\nAll planted facts hold ✓");

// Data access layer. This is the ONLY file that knows the data lives in CSV
// files. Everything else calls these functions, so swapping CSV for a real
// database later means rewriting this file and nothing else.

import { readFileSync } from "node:fs";
import path from "node:path";
import Papa from "papaparse";

/** The period the demo data covers. Tools refuse questions outside it. */
export const DATA_COVERAGE = { from: "2026-06-01", to: "2026-11-30" } as const;

/** "Today" in the demo is fixed, so relative questions always give the same answer. */
export const TODAY = "2026-11-30";
export const NOW = "2026-11-30T16:00";

export type Customer = {
  id: string;
  name: string;
  type: "privat" | "bedrift";
  municipality: string;
  created_at: string;
};

export type LeadStatus = "ny" | "kontaktet" | "tilbud" | "vunnet" | "tapt";
export const OPEN_STATUSES: LeadStatus[] = ["ny", "kontaktet", "tilbud"];

export type Lead = {
  id: string;
  customer_id: string;
  source: "nettside" | "facebook" | "google" | "anbefaling";
  campaign_id: string | null;
  product: string;
  status: LeadStatus;
  created_at: string;
  first_contact_at: string | null;
  last_contact_at: string | null;
};

export type Sale = {
  id: string;
  customer_id: string;
  lead_id: string | null;
  product: "varmepumpe" | "service" | "reparasjon" | "tilbehør";
  amount_nok: number;
  date: string;
};

export type Campaign = {
  id: string;
  name: string;
  channel: string;
  start_date: string;
  end_date: string;
  spend_nok: number;
};

export type Inquiry = {
  id: string;
  customer_name: string;
  channel: "epost" | "skjema" | "chat";
  topic: string;
  message: string;
  received_at: string;
  handled: boolean;
};

export type Db = {
  customers: Customer[];
  leads: Lead[];
  sales: Sale[];
  campaigns: Campaign[];
  inquiries: Inquiry[];
};

export const DATA_DIR = path.join(process.cwd(), "data");

type Row = Record<string, string>;

function readCsv(file: string): Row[] {
  const text = readFileSync(path.join(DATA_DIR, file), "utf8");
  const result = Papa.parse<Row>(text, { header: true, skipEmptyLines: true });
  if (result.errors.length > 0) {
    throw new Error(`Could not parse ${file}: ${result.errors[0].message}`);
  }
  return result.data;
}

const orNull = (value: string | undefined) => (value ? value : null);

let cache: Db | null = null;

/** Reads all CSV files once and keeps them in memory. */
export function loadData(): Db {
  if (cache) return cache;
  cache = {
    customers: readCsv("customers.csv").map((r) => ({
      id: r.id,
      name: r.name,
      type: r.type as Customer["type"],
      municipality: r.municipality,
      created_at: r.created_at,
    })),
    leads: readCsv("leads.csv").map((r) => ({
      id: r.id,
      customer_id: r.customer_id,
      source: r.source as Lead["source"],
      campaign_id: orNull(r.campaign_id),
      product: r.product,
      status: r.status as LeadStatus,
      created_at: r.created_at,
      first_contact_at: orNull(r.first_contact_at),
      last_contact_at: orNull(r.last_contact_at),
    })),
    sales: readCsv("sales.csv").map((r) => ({
      id: r.id,
      customer_id: r.customer_id,
      lead_id: orNull(r.lead_id),
      product: r.product as Sale["product"],
      amount_nok: Number(r.amount_nok),
      date: r.date,
    })),
    campaigns: readCsv("campaigns.csv").map((r) => ({
      id: r.id,
      name: r.name,
      channel: r.channel,
      start_date: r.start_date,
      end_date: r.end_date,
      spend_nok: Number(r.spend_nok),
    })),
    inquiries: readCsv("inquiries.csv").map((r) => ({
      id: r.id,
      customer_name: r.customer_name,
      channel: r.channel as Inquiry["channel"],
      topic: r.topic,
      message: r.message,
      received_at: r.received_at,
      handled: r.handled === "true",
    })),
  };
  return cache;
}

/** Used by the seed script after it rewrites the files. */
export function clearDataCache() {
  cache = null;
}

export function getCustomerName(id: string): string {
  return loadData().customers.find((c) => c.id === id)?.name ?? "Ukjent kunde";
}

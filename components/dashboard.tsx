// Small building blocks for the front-page dashboard (server components).

import Link from "next/link";
import { localePath, type Lang } from "@/lib/i18n";

/** A link that opens the analysis chat and asks the question right away. */
export const askHref = (lang: Lang, question: string) => `${localePath(lang, "/analyse")}?q=${encodeURIComponent(question)}`;

export function KpiCard(props: {
  title: string;
  value: string;
  detail?: string;
  href?: string;
  linkText?: string;
  attention?: boolean;
}) {
  return (
    <div
      className={`flex flex-col rounded-xl border bg-white p-3 shadow-sm sm:p-4 ${props.attention ? "border-amber-300" : "border-zinc-200"}`}
    >
      <p className="text-sm text-zinc-600">{props.title}</p>
      <p className="mt-1 text-xl font-semibold tracking-tight tabular-nums sm:text-2xl">{props.value}</p>
      {props.detail && <p className="mt-0.5 text-sm text-zinc-500">{props.detail}</p>}
      {props.href && (
        <Link href={props.href} className="mt-auto pt-3 text-sm font-medium text-emerald-700 hover:text-emerald-900">
          {props.linkText} →
        </Link>
      )}
    </div>
  );
}

export function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm sm:p-5">
      <h2 className="font-semibold tracking-tight">{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

export type CampaignRow = {
  name: string;
  channel: string;
  status: string;
  spend: string;
  sales: number;
  costPerSale: string;
  best: boolean;
};

type Headings = { campaign: string; spent: string; sales: string; perSale: string; lowest: string };

export function CampaignTable({ rows, headings: h }: { rows: CampaignRow[]; headings: Headings }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="text-xs uppercase tracking-wide text-zinc-500">
          <tr>
            <th className="py-2 pr-3 font-medium">{h.campaign}</th>
            <th className="hidden py-2 pr-3 text-right font-medium sm:table-cell">{h.spent}</th>
            <th className="py-2 pr-3 text-right font-medium">{h.sales}</th>
            <th className="py-2 text-right font-medium">{h.perSale}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.name} className="border-t border-zinc-100">
              <td className="py-2 pr-3">
                <span className="font-medium">{row.name}</span>
                {row.best && (
                  <span className="ml-1.5 whitespace-nowrap rounded-full bg-emerald-100 px-1.5 py-0.5 text-xs font-medium text-emerald-800">
                    {h.lowest}
                  </span>
                )}
                <span className="block text-xs text-zinc-500">
                  {row.channel} · {row.status}
                </span>
              </td>
              <td className="hidden whitespace-nowrap py-2 pr-3 text-right tabular-nums sm:table-cell">{row.spend}</td>
              <td className="py-2 pr-3 text-right tabular-nums">{row.sales}</td>
              <td className={`whitespace-nowrap py-2 text-right tabular-nums ${row.best ? "font-semibold" : ""}`}>{row.costPerSale}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function AskCard({ href, title, text }: { href: string; title: string; text: string }) {
  return (
    <Link
      href={href}
      className="block rounded-xl border border-zinc-200 bg-white p-4 shadow-sm transition-colors hover:border-emerald-300 hover:bg-emerald-50"
    >
      <p className="font-medium">{title}</p>
      <p className="mt-1 text-sm text-zinc-600">{text}</p>
    </Link>
  );
}

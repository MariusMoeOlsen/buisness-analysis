import type { Metadata } from "next";
import { Inbox, type InboxInquiry } from "@/components/inbox";
import { loadData } from "@/lib/data";

export const metadata: Metadata = { title: "Innboks · VekstPilot AI" };

export default function InboxPage() {
  // The unhandled inquiries, newest first.
  const inquiries: InboxInquiry[] = loadData()
    .inquiries.filter((i) => !i.handled)
    .sort((a, b) => b.received_at.localeCompare(a.received_at))
    .map(({ id, customer_name, channel, message, received_at }) => ({ id, customer_name, channel, message, received_at }));

  return (
    <div className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
      <h1 className="text-xl font-semibold tracking-tight">Innboks</h1>
      <p className="mt-1 text-sm text-zinc-600">
        Henvendelsesagenten leser hver henvendelse, slår opp i firmaets egen info og lager et svarutkast. Ingenting
        sendes før du godkjenner det, og i denne demoen sendes det aldri noe på ekte.
      </p>
      <Inbox inquiries={inquiries} />
    </div>
  );
}

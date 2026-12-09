import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Inbox, type InboxInquiry } from "@/components/inbox";
import { loadData } from "@/lib/data";
import { TEXT, isLang } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/innboks">): Promise<Metadata> {
  const { lang } = await params;
  return { title: `${isLang(lang) ? TEXT[lang].inbox.metaTitle : "Innboks"} · VekstPilot AI` };
}

export default async function InboxPage({ params }: PageProps<"/[lang]/innboks">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const t = TEXT[lang].inbox;

  // The unhandled inquiries, newest first.
  const inquiries: InboxInquiry[] = loadData()
    .inquiries.filter((i) => !i.handled)
    .sort((a, b) => b.received_at.localeCompare(a.received_at))
    .map(({ id, customer_name, channel, message, received_at }) => ({ id, customer_name, channel, message, received_at }));

  return (
    <div className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
      <h1 className="text-xl font-semibold tracking-tight">{t.title}</h1>
      <p className="mt-1 text-sm text-zinc-600">{t.intro}</p>
      {t.dataNote && <p className="mt-2 text-sm text-zinc-500">{t.dataNote}</p>}
      <Inbox lang={lang} inquiries={inquiries} />
    </div>
  );
}

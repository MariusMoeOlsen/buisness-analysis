import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AgentChat } from "@/components/agent-chat";
import { TEXT, isLang } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/analyse">): Promise<Metadata> {
  const { lang } = await params;
  return { title: `${isLang(lang) ? TEXT[lang].chat.metaTitle : "Analyse"} · VekstPilot AI` };
}

export default async function AnalysePage({ params }: PageProps<"/[lang]/analyse">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const t = TEXT[lang].chat;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 py-6">
      <h1 className="text-xl font-semibold tracking-tight">{t.title}</h1>
      <p className="mt-1 text-sm text-zinc-600">{t.intro}</p>
      <AgentChat lang={lang} />
    </div>
  );
}

"use client";

// The NO / EN switch in the header: the same page in the other language.
// The language is part of the URL ("/innboks" or "/en/innboks"), so a link is
// all it takes, and every page can be shared in either language.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { TEXT, localePath, type Lang } from "@/lib/i18n";

export function LanguageSwitch({ lang }: { lang: Lang }) {
  // The page without its language prefix: "/en/innboks" -> "/innboks".
  const page = usePathname().replace(/^\/(en|no)(?=\/|$)/, "") || "/";
  const other: Lang = lang === "en" ? "no" : "en";

  return (
    <Link
      href={localePath(other, page)}
      title={TEXT[lang].switchTo.title}
      hrefLang={TEXT[other].htmlLang}
      className="rounded-md border border-zinc-300 px-2 py-1 text-xs font-semibold text-zinc-700 hover:border-emerald-400 hover:text-emerald-800"
    >
      {TEXT[lang].switchTo.label}
    </Link>
  );
}

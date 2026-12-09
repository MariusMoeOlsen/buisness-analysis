import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Geist, Geist_Mono } from "next/font/google";
import { LanguageSwitch } from "@/components/language-switch";
import { LANGS, TEXT, isLang, localePath } from "@/lib/i18n";
import "../globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

// Both languages are built at deploy time: "/" (Norwegian) and "/en" (English).
export function generateStaticParams() {
  return LANGS.map((lang) => ({ lang }));
}

export async function generateMetadata({ params }: LayoutProps<"/[lang]">): Promise<Metadata> {
  const { lang } = await params;
  return { title: "VekstPilot AI", description: isLang(lang) ? TEXT[lang].description : undefined };
}

export default async function RootLayout({ children, params }: LayoutProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const t = TEXT[lang];

  return (
    <html lang={t.htmlLang} className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        <header className="border-b border-zinc-200 bg-white">
          <div className="mx-auto flex h-14 w-full max-w-5xl items-center gap-3 px-4 sm:gap-6">
            <Link href={localePath(lang, "/")} className="flex items-center gap-2 whitespace-nowrap font-semibold tracking-tight">
              <span className="grid size-7 place-items-center rounded-md bg-emerald-600 text-sm text-white">V</span>
              <span className="hidden sm:inline">VekstPilot AI</span>
            </Link>
            <nav className="flex gap-3 text-sm text-zinc-600 sm:gap-4">
              <Link href={localePath(lang, "/")} className="hover:text-zinc-900">
                {t.nav.overview}
              </Link>
              <Link href={localePath(lang, "/analyse")} className="hover:text-zinc-900">
                {t.nav.analysis}
              </Link>
              <Link href={localePath(lang, "/innboks")} className="hover:text-zinc-900">
                {t.nav.inbox}
              </Link>
            </nav>
            <span className="ml-auto whitespace-nowrap rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-800">
              <span className="sm:hidden">{t.badgeShort}</span>
              <span className="hidden sm:inline">{t.badgeLong}</span>
            </span>
            <LanguageSwitch lang={lang} />
          </div>
        </header>
        <main className="flex flex-1 flex-col">{children}</main>
      </body>
    </html>
  );
}

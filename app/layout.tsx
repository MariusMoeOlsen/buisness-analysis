import type { Metadata } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "VekstPilot AI",
  description: "AI-assistent for vekst i små og mellomstore bedrifter. Demo med fiktive data.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="nb" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        <header className="border-b border-zinc-200 bg-white">
          <div className="mx-auto flex h-14 w-full max-w-5xl items-center gap-3 px-4 sm:gap-6">
            <Link href="/" className="flex items-center gap-2 whitespace-nowrap font-semibold tracking-tight">
              <span className="grid size-7 place-items-center rounded-md bg-emerald-600 text-sm text-white">V</span>
              <span className="hidden sm:inline">VekstPilot AI</span>
            </Link>
            <nav className="flex gap-3 text-sm text-zinc-600 sm:gap-4">
              <Link href="/" className="hover:text-zinc-900">
                Oversikt
              </Link>
              <Link href="/analyse" className="hover:text-zinc-900">
                Analyse
              </Link>
              <Link href="/innboks" className="hover:text-zinc-900">
                Innboks
              </Link>
            </nav>
            <span className="ml-auto whitespace-nowrap rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-800">
              <span className="sm:hidden">Demodata</span>
              <span className="hidden sm:inline">Fiktive demodata · Romsdal Varme AS</span>
            </span>
          </div>
        </header>
        <main className="flex flex-1 flex-col">{children}</main>
      </body>
    </html>
  );
}

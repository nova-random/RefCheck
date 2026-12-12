import type { Metadata } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans } from "next/font/google";
import Link from "next/link";
import { Suspense } from "react";
import { Pestanas } from "@/components/Header";
import "./globals.css";

// IBM Plex: drawn for technical documentation, and its mono is a true sibling for dates, ids and sources.
const plexSans = IBM_Plex_Sans({
  variable: "--font-plex-sans",
  subsets: ["latin"],
});

const plexMono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
});

export const metadata: Metadata = {
  title: "Fast check",
  description: "Contrasta los CV de tus candidatos con la red profesional y valida primero lo que importa",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${plexSans.variable} ${plexMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col bg-paper text-ink">
        <header className="border-b border-rule bg-surface">
          <div className="mx-auto flex min-h-15 max-w-6xl flex-wrap items-center gap-x-8 px-4 sm:px-7">
            <Link href="/" className="inline-flex min-h-11 items-center text-[17px] font-bold tracking-tight">
              Fast check
            </Link>
            <nav aria-label="Principal" className="order-3 flex w-full gap-6 self-stretch sm:order-none sm:w-auto sm:flex-1">
              <Suspense>
                <Pestanas />
              </Suspense>
            </nav>
            <div className="ml-auto hidden flex-col text-right sm:ml-0 sm:flex">
              <span className="text-sm font-semibold">Pablo R.</span>
              <span className="text-[13px] text-muted">Talent acquisition · Derporis</span>
            </div>
          </div>
        </header>
        {children}
      </body>
    </html>
  );
}

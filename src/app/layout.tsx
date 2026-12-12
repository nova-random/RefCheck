import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import { Suspense } from "react";
import { Pestanas } from "@/components/Cabecera";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Fast check",
  description: "Contrasta los CV de tus candidatos con la red profesional y valida primero lo que importa",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col bg-[#F7F7F5] text-zinc-900">
        <header className="border-b border-stone-200 bg-white">
          <div className="mx-auto flex min-h-16 max-w-6xl flex-wrap items-center gap-x-8 gap-y-2 px-6 py-2">
            <Link href="/" className="text-[17px] font-bold tracking-tight">
              Fast check
            </Link>
            <nav aria-label="Principal" className="order-3 flex w-full gap-1 sm:order-none sm:w-auto sm:flex-1">
              <Suspense>
                <Pestanas />
              </Suspense>
            </nav>
            <div className="ml-auto flex items-center gap-2.5 sm:ml-0">
              <span aria-hidden className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-50 text-[13px] font-semibold text-blue-800">
                PR
              </span>
              <span className="hidden flex-col sm:flex">
                <span className="text-sm font-semibold">Pablo R.</span>
                <span className="text-xs text-zinc-500">Talent acquisition · Derporis</span>
              </span>
            </div>
          </div>
        </header>
        {children}
      </body>
    </html>
  );
}

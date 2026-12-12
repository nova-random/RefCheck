import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import { Suspense } from "react";
import { Account } from "@/components/Account";
import { Pestanas } from "@/components/Header";
import { hayCuentas, miRol } from "@/lib/auth";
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
  description: "Check your candidates' CVs against the professional network and validate what matters first",
};

/** The tabs of the signed-in user's part of the app. */
async function PestanasPorRol() {
  return <Pestanas rol={hayCuentas ? await miRol() : "recruiter"} />;
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col bg-[#F7F7F5] text-zinc-900">
        <header className="border-b border-stone-200 bg-white">
          <div className="mx-auto flex min-h-16 max-w-6xl flex-wrap items-center gap-x-8 gap-y-2 px-6 py-2">
            <Link href="/" className="text-[17px] font-bold tracking-tight">
              Fast check
            </Link>
            <nav aria-label="Main" className="order-3 flex w-full gap-1 sm:order-none sm:w-auto sm:flex-1">
              <Suspense>
                <PestanasPorRol />
              </Suspense>
            </nav>
            <div className="ml-auto flex items-center gap-2.5 sm:ml-0">
              <Suspense>
                <Account />
              </Suspense>
            </div>
          </div>
        </header>
        {children}
      </body>
    </html>
  );
}

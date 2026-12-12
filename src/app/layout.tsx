import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Suspense } from "react";
import { Account } from "@/components/Account";
import { AppShell } from "@/components/Sidebar";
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

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col bg-[#F7F7F5] text-zinc-900">
        <AppShell
          cuenta={
            <Suspense>
              <Account />
            </Suspense>
          }
        >
          {children}
        </AppShell>
      </body>
    </html>
  );
}

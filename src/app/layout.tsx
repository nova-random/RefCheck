import type { Metadata } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans } from "next/font/google";
import { Suspense } from "react";
import { Account } from "@/components/Account";
import { AppShell, Menu } from "@/components/Sidebar";
import { hayCuentas, miRol } from "@/lib/auth";
import "./globals.css";

// IBM Plex: a working typeface with tabular figures, and a mono for dates, scores and sources (DESIGN.md §5).
const plexSans = IBM_Plex_Sans({ variable: "--font-plex-sans", subsets: ["latin"] });
const plexMono = IBM_Plex_Mono({ variable: "--font-plex-mono", subsets: ["latin"], weight: ["400", "500"] });

export const metadata: Metadata = {
  title: "Fast check",
  description: "Check your candidates' CVs against the professional network and validate what matters first",
};

/** The menu of the signed-in user's part of the app. */
async function MenuPorRol() {
  return <Menu rol={hayCuentas ? await miRol() : "recruiter"} />;
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${plexSans.variable} ${plexMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col bg-paper text-ink">
        {/* The shell reads the pathname, which a route with an unknown [id] only has at request time:
            without this boundary `next build` stops on those routes (Cache Components). */}
        <Suspense>
          <AppShell
            menu={
              <Suspense>
                <MenuPorRol />
              </Suspense>
            }
            cuenta={
              <Suspense>
                <Account />
              </Suspense>
            }
          >
            {children}
          </AppShell>
        </Suspense>
      </body>
    </html>
  );
}

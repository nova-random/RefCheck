import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { connection } from "next/server";
import { Suspense } from "react";
import { Account } from "@/components/Account";
import { AppShell, Menu, MenuExtras } from "@/components/Sidebar";
import { DEMO, hayCuentas, miRol, quienSoy } from "@/lib/auth";
import "./globals.css";

const ui = Geist({ variable: "--font-ui", subsets: ["latin"] });
const uiMono = Geist_Mono({ variable: "--font-ui-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "RefCheck",
  description: "Check your candidates' CVs against the professional network and validate what matters first",
};

/** The menu of the signed-in user's part of the app. */
async function MenuPorRol() {
  if (!hayCuentas) return <Menu rol="recruiter" empresa={DEMO.empresa} />;
  await connection(); // the role and the name come from this request's cookies
  const [rol, yo] = await Promise.all([miRol(), quienSoy()]);
  return <Menu rol={rol} empresa={yo?.empresa ?? ""} />;
}

async function ExtrasPorRol() {
  if (hayCuentas) await connection();
  return <MenuExtras rol={hayCuentas ? await miRol() : "recruiter"} />;
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${ui.variable} ${uiMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col bg-paper text-ink">
        <AppShell
          menu={
            <Suspense>
              <MenuPorRol />
            </Suspense>
          }
          extras={
            <Suspense>
              <ExtrasPorRol />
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
      </body>
    </html>
  );
}

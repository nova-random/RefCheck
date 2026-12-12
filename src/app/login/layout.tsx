import type { Metadata } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans } from "next/font/google";

export const metadata: Metadata = { title: "Sign in · Fast check" };

// The sign-in page keeps its own look (DESIGN.md): its typefaces and the tokens in globals.css (.portada),
// whatever the theme of the app behind it.
const plexSans = IBM_Plex_Sans({ variable: "--font-plex-sans", subsets: ["latin"] });
const plexMono = IBM_Plex_Mono({ variable: "--font-plex-mono", subsets: ["latin"], weight: ["400", "500"] });

export default function LoginLayout({ children }: LayoutProps<"/login">) {
  return <div className={`portada ${plexSans.variable} ${plexMono.variable}`}>{children}</div>;
}

// /about — what RefCheck is and how it decides, for visitors and for agents checking who is behind the site.
import type { Metadata } from "next";
import Link from "next/link";
import { Apartado, PaginaTexto, enlaceTexto, lista } from "@/components/Publica";
import { SITIO } from "@/lib/agentes";

export const metadata: Metadata = {
  metadataBase: new URL(SITIO),
  title: "About · RefCheck",
  description: "What RefCheck is, what it checks on a CV and how it reaches a verdict.",
  alternates: { canonical: "/about" },
};

export default function About() {
  return (
    <PaginaTexto
      titulo="RefCheck checks what a CV says before you rely on it."
      entradilla="A CV is a list of claims. RefCheck sets each one against the records that can confirm it, says which hold up, and tells the recruiter who could confirm the rest."
    >
      <Apartado titulo="Why it exists">
        <p>
          Recruiters read hundreds of CVs and can verify only a few of them, usually late, with a reference call after the interviews. A wrong title, stretched
          dates or an employer that does not exist are found when they are expensive to fix. RefCheck moves that check to the start, and makes it take seconds
          instead of days.
        </p>
      </Apartado>
      <Apartado titulo="What it checks">
        <ul className={lista}>
          <li>That each employer exists in the records.</li>
          <li>That titles and dates match the candidate&apos;s professional history, when they are in the network.</li>
          <li>The career itself: overlaps, gaps, impossible dates and promotions that came too fast.</li>
          <li>What the web says about the claims no record covers.</li>
          <li>Who worked at the same place at the same time and could confirm it, and how close they are to the candidate.</li>
        </ul>
      </Apartado>
      <Apartado titulo="How it decides">
        <p>
          The comparison with the records is deterministic: every finding cites the row behind it, and the same CV gives the same result. AI reads the CV and
          writes the report, but a verdict never rests on a model&apos;s opinion alone. A claim backed only by what the candidate says about themselves is marked
          as such, and RefCheck never calls a candidate a liar: it says what the records show and suggests who to ask.
        </p>
      </Apartado>
      <Apartado titulo="Who uses it">
        <p>
          Recruiters and hiring teams, in the app or from their AI assistant through the RefCheck MCP server (see the <Link className={enlaceTexto} href="/docs">docs</Link>
          ). Each company has its own space, and only its members see its jobs and candidates.
        </p>
      </Apartado>
    </PaginaTexto>
  );
}

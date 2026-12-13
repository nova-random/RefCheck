// The landing: what someone without an account sees at "/" (src/proxy.ts rewrites "/" here when there is no
// session; signed in, "/" stays the recruiter's home). What RefCheck does, how, and how to use it from an AI
// assistant, with the organisation in JSON-LD for agents and search.
import type { Metadata } from "next";
import Link from "next/link";
import { PlatformLogo } from "@/components/PlatformLogo";
import { PaginaPublica, anchoPublico } from "@/components/Publica";
import { btn1, btn2 } from "@/components/ui";
import { DESCRIPCION, MCP, SITIO } from "@/lib/agentes";
import { LOGOS } from "@/lib/logos";
import { EscenaViva } from "./EscenaViva";

const TITULO = "RefCheck: know which CV lines hold up, and who can confirm the rest";
const RESUMEN =
  "RefCheck reads every CV line by line and checks each claim against employer records, the web and people who worked with the candidate. One report per candidate, with a source for every line.";

export const metadata: Metadata = {
  metadataBase: new URL(SITIO),
  title: { absolute: TITULO },
  description: RESUMEN,
  alternates: { canonical: "/" },
  openGraph: { type: "website", url: "/", siteName: "RefCheck", title: TITULO, description: RESUMEN, locale: "en" },
  twitter: { card: "summary_large_image", title: TITULO, description: RESUMEN },
};

const PASOS = [
  {
    titulo: "It reads the CV.",
    texto: "Paste the text or drop the PDF. Claude pulls out every claim: employers, titles, dates and years of experience.",
  },
  {
    titulo: "It checks each claim.",
    texto:
      "Each line is set against employer records and the candidate's professional history, then against the web. Overlaps, gaps, impossible dates and fast promotions are flagged, each with the record behind it.",
  },
  {
    titulo: "It asks who can confirm the rest.",
    texto:
      "What no record settles goes to someone who worked there at the same time. They answer by call or chat, and the answer lands in the report.",
  },
];

const PREGUNTAS = [
  "Which candidates should I validate first this week, and why?",
  "What does the check contradict on this CV, and who could confirm it?",
  "Here are 4 CVs: which jobs do they fit? Add them and tell me who to validate first.",
];

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${SITIO}/#organization`,
      name: "RefCheck",
      url: `${SITIO}/`,
      logo: `${SITIO}/logo.svg`,
      description: DESCRIPCION,
    },
    {
      "@type": "SoftwareApplication",
      name: "RefCheck",
      url: `${SITIO}/`,
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web",
      description: RESUMEN,
      publisher: { "@id": `${SITIO}/#organization` },
    },
  ],
};

export default function Bienvenida() {
  const mcp = `${SITIO}${MCP.ruta}`;
  return (
    <PaginaPublica>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />

      <section aria-labelledby="titular" className={`${anchoPublico} pt-12 sm:pt-16`}>
        <h1 id="titular" className="max-w-[860px] text-[34px] font-semibold leading-[1.05] tracking-[-0.025em] sm:text-[56px]" style={{ textWrap: "balance" }}>
          Know which CV lines hold up, and who can confirm the rest.
        </h1>
        <p className="mt-5 max-w-[680px] text-[17px] leading-relaxed text-muted sm:text-[19px]" style={{ textWrap: "pretty" }}>
          {RESUMEN}
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/login" className={`${btn1} min-h-11 px-5 text-[15px]`}>
            Sign in to RefCheck
          </Link>
          <Link href="/docs" className={`${btn2} min-h-11 px-5 text-[15px]`}>
            Connect your AI assistant
          </Link>
        </div>
        <div className="mt-12 rounded-panel bg-surface p-4 sm:p-8">
          <EscenaViva />
        </div>
      </section>

      <section aria-labelledby="como" className={`${anchoPublico} pt-20`}>
        <h2 id="como" className="text-[24px] font-semibold tracking-[-0.015em]">
          How it works.
        </h2>
        <ol className="mt-6 rounded-panel bg-surface">
          {PASOS.map((p, i) => (
            <li key={p.titulo} className="flex gap-5 border-b border-rule px-6 py-6 last:border-0 sm:px-8">
              <span className="w-6 shrink-0 text-[19px] font-semibold tabular-nums text-muted">{i + 1}</span>
              <span className="flex max-w-[720px] flex-col gap-1.5">
                <span className="text-[19px] font-semibold tracking-[-0.01em]">{p.titulo}</span>
                <span className="text-[15px] leading-relaxed text-muted">{p.texto}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="ia" className={`${anchoPublico} pt-20`}>
        <h2 id="ia" className="text-[24px] font-semibold tracking-[-0.015em]">
          Ask from your AI assistant.
        </h2>
        <p className="mt-2 max-w-[680px] text-[15px] leading-relaxed text-muted">
          RefCheck is an MCP server too. Add it to Claude, ChatGPT, Cursor or VS Code, sign in once, and ask about your jobs and candidates in plain words.
        </p>
        <div className="mt-6 grid gap-4 lg:grid-cols-[1fr_1fr]">
          <div className="flex flex-col gap-4 rounded-panel bg-surface px-6 py-6 sm:px-8">
            <p className="text-[13px] font-semibold">Server address</p>
            <code className="font-code break-all rounded-control bg-side px-3.5 py-3 text-[14px]">{mcp}</code>
            <p className="text-[14px] text-muted">Streamable HTTP. Your assistant signs you in with OAuth, so there is no key to copy.</p>
            <Link href="/docs" className="text-[14px] text-accent hover:underline">
              How to connect ›
            </Link>
          </div>
          <ul className="flex flex-col rounded-panel bg-surface px-6 py-2 sm:px-8">
            {PREGUNTAS.map((q) => (
              <li key={q} className="border-b border-rule py-4 text-[15px] leading-relaxed last:border-0">
                “{q}”
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section aria-labelledby="herramientas" className={`${anchoPublico} pt-20`}>
        <h2 id="herramientas" className="text-[24px] font-semibold tracking-[-0.015em]">
          Works with the tools you already hire with.
        </h2>
        <div className="mt-6 flex flex-col gap-6 rounded-panel bg-surface px-6 py-6 sm:px-8">
          {LOGOS.map((g) => (
            <div key={g.titulo} className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-8">
              <p className="w-44 shrink-0 text-[13px] text-muted">{g.titulo}</p>
              <ul className="flex flex-wrap items-center gap-x-8 gap-y-3">
                {g.logos.map((l) => (
                  <li key={l.id} className="flex items-center gap-2 text-[15px] font-semibold tracking-[-0.01em]">
                    <PlatformLogo id={l.id} nombre={l.nombre} tam={20} />
                    {l.nombre}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="empezar" className={`${anchoPublico} pt-20`}>
        <div className="flex flex-col items-start gap-5 rounded-panel bg-surface px-6 py-10 sm:px-10">
          <h2 id="empezar" className="text-[24px] font-semibold tracking-[-0.015em]">
            Check your next CV before the interview. <span className="text-muted">It takes seconds.</span>
          </h2>
          <Link href="/login" className={`${btn1} min-h-11 px-5 text-[15px]`}>
            Get started
          </Link>
        </div>
      </section>
    </PaginaPublica>
  );
}

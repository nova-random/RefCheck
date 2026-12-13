// The frame of the pages anyone can open without an account: the landing, docs, about, contact, privacy,
// terms and the 404. Like the sign-in page it covers the app's top bar (fixed, full viewport), so a visitor
// never sees the recruiter menu. The footer links every public page.
import Link from "next/link";
import type { ReactNode } from "react";
import { Sello } from "@/components/Sidebar";
import { btn1 } from "@/components/ui";

const PIE = [
  { href: "/docs", texto: "Docs" },
  { href: "/about", texto: "About" },
  { href: "/contact", texto: "Contact" },
  { href: "/privacy", texto: "Privacy" },
  { href: "/terms", texto: "Terms" },
];

/** A link inside running text. */
export const enlaceTexto = "text-accent underline decoration-accent/30 underline-offset-2 hover:decoration-accent";
/** A bulleted list inside running text. */
export const lista = "flex list-disc flex-col gap-1.5 pl-5 marker:text-muted";

export const anchoPublico ="mx-auto w-full max-w-[1120px] px-4 sm:px-8";

export function PaginaPublica({ children }: { children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-paper text-ink">
      <header className="sticky top-0 z-10 bg-paper/90 backdrop-blur">
        <div className={`${anchoPublico} flex h-[60px] items-center justify-between gap-4`}>
          <Link href="/" className="flex items-center gap-2.5 text-[17px] font-semibold tracking-[-0.02em]">
            <Sello />
            RefCheck
          </Link>
          <nav aria-label="Main" className="flex items-center gap-5 text-[14px]">
            <Link href="/docs" className="text-ink hover:text-accent">
              Docs
            </Link>
            <Link href="/login" className={btn1}>
              Sign in
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="mt-20 border-t border-rule">
        <div className={`${anchoPublico} flex flex-col gap-3 py-8 text-[13px] text-muted sm:flex-row sm:items-center sm:justify-between`}>
          <p>RefCheck. CV verification for recruiters.</p>
          <nav aria-label="Footer">
            <ul className="flex flex-wrap gap-x-5 gap-y-2">
              {PIE.map((p) => (
                <li key={p.href}>
                  <Link href={p.href} className="hover:text-accent">
                    {p.texto}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </footer>
    </div>
  );
}

/** A page of text (about, contact, privacy, terms): a headline sentence, then sections in one white panel. */
export function PaginaTexto({ titulo, entradilla, actualizado, children }: { titulo: string; entradilla: string; actualizado?: string; children: ReactNode }) {
  return (
    <PaginaPublica>
      <article className={`${anchoPublico} pt-12`}>
        <h1 className="max-w-[760px] text-[30px] font-semibold leading-[1.08] tracking-[-0.022em] sm:text-[40px]" style={{ textWrap: "balance" }}>
          {titulo}
        </h1>
        <p className="mt-4 max-w-[680px] text-[17px] leading-relaxed text-muted">{entradilla}</p>
        {actualizado && <p className="mt-3 text-[13px] text-muted">Last updated {actualizado}.</p>}
        <div className="mt-10 max-w-[760px] rounded-panel bg-surface px-6 py-8 sm:px-10 sm:py-10">
          <div className="flex flex-col gap-8 text-[15px] leading-relaxed">{children}</div>
        </div>
      </article>
    </PaginaPublica>
  );
}

/** One section of a text page. */
export function Apartado({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-[19px] font-semibold tracking-[-0.01em]">{titulo}</h2>
      {children}
    </section>
  );
}

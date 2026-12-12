// Shared pieces of the screens outside the recruiter's app (My validations, the witness conversation, the
// candidate's own area). They follow DESIGN.md like the rest of the app: Plex, ink on paper, square state
// markers. This file keeps the names those screens already import.
import type { ReactNode } from "react";
import { btn1, btn2, campo, Marca as MarcaEstado, type Tono } from "@/components/ui";

export const AZUL = "var(--color-accent)";
export const TINTA = "var(--color-ink)";
export const GRIS = "var(--color-muted)";

// ---------- the four outcomes of a CV line ----------
export type Estado = "verificada" | "matizada" | "desmentida" | "pendiente";
const TONO: Record<Estado, Tono> = { verificada: "ok", matizada: "revisar", desmentida: "riesgo", pendiente: "ninguno" };
export const ESTADO: Record<Estado, { texto: string; boli: string; fondo: string; borde: string }> = {
  verificada: { texto: "Confirmed", boli: "var(--color-ok)", fondo: "var(--color-ok-tint)", borde: "var(--color-rule)" },
  matizada: { texto: "Corrected", boli: "var(--color-review)", fondo: "var(--color-review-tint)", borde: "var(--color-rule)" },
  desmentida: { texto: "Refuted", boli: "var(--color-risk)", fondo: "var(--color-risk-tint)", borde: "var(--color-rule)" },
  pendiente: { texto: "Not checked yet", boli: "var(--color-none)", fondo: "var(--color-none-tint)", borde: "var(--color-rule)" },
};

/** The state marker for an outcome: the same square the rest of the app uses (DESIGN.md §7). */
export function Marca({ estado, size = 22 }: { estado: Estado; size?: number }) {
  const lado = Math.max(9, Math.round(size * 0.42));
  return (
    <span aria-hidden className="inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <span className="block rounded-full" style={{ width: lado, height: lado, background: ESTADO[estado].boli }} />
    </span>
  );
}

export function Etiqueta({ estado, children }: { estado: Estado; children?: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-[7px] whitespace-nowrap text-[13px] font-semibold" style={{ color: ESTADO[estado].boli }}>
      <MarcaEstado tono={TONO[estado]} />
      {children ?? ESTADO[estado].texto}
    </span>
  );
}

/** A note on a CV line, in the colour of its outcome. */
export function Nota({ estado, children }: { estado: Estado; children: ReactNode }) {
  return (
    <span className="inline-block text-[14px] font-medium leading-6" style={{ color: ESTADO[estado].boli }}>
      {children}
    </span>
  );
}

/**
 * Full-screen shell for pages outside the recruiter's app (the witness and the candidate have no access to it).
 * It covers the shared shell on purpose, like the sign-in page.
 */
export function Fuera({ quien, children }: { quien?: ReactNode; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-paper text-ink">
      <header className="border-b border-rule bg-surface">
        <div className="mx-auto flex min-h-15 w-full max-w-5xl items-center gap-3 px-4 sm:px-7">
          <span className="text-[17px] font-semibold tracking-[-0.01em]">RefCheck</span>
          <span className="ml-auto text-[13px] text-muted">{quien}</span>
        </div>
      </header>
      {children}
    </div>
  );
}

export const boton = btn1;
export const boton2 = btn2;
export const entrada = campo;

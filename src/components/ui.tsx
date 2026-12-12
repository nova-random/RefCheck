// Shared pieces of the Fast check style. The rules behind every value are in DESIGN.md.
import Link from "next/link";
import type { ReactNode } from "react";
import type { Prioridad } from "@/lib/priority";
import type { ResultadoCheck } from "@/lib/types";

const transicion = "transition-colors duration-[120ms] ease-out";

// The one pill on a screen: the main action.
export const btn1 = `inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-accent px-5 text-[15px] font-semibold text-white hover:bg-accent-hover disabled:opacity-40 ${transicion}`;
export const btn2 = `inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-rule bg-surface px-4 text-sm font-semibold text-ink hover:bg-none-tint disabled:opacity-40 ${transicion}`;
export const enlace = "inline-flex min-h-11 items-center text-sm font-medium text-accent hover:underline";
export const tarjeta = "rounded-panel border border-rule bg-surface shadow-soft";
export const campo =
  "min-h-11 w-full rounded-control border border-control-border bg-surface px-3 py-2 text-[15px] text-ink placeholder:text-muted";
export const etiquetaSeccion = "text-[13px] font-semibold text-muted";

// Type scale (DESIGN.md §5).
export const tVeredicto = "text-[44px] max-[699px]:text-[34px] font-bold tracking-[-0.03em] leading-none";
export const tTitulo = "text-[32px] font-bold tracking-[-0.025em] leading-tight";
export const tSeccion = "text-lg font-bold tracking-[-0.01em]";
export const tFila = "text-base font-semibold";
export const tMeta = "text-[13px] text-muted";
export const num = "font-mono tabular-nums";

// States are meanings, never decoration (DESIGN.md §4). "pendiente": someone can settle it.
export type Tono = "riesgo" | "revisar" | "ok" | "ninguno" | "pendiente";

const TEXTO: Record<Tono, string> = {
  riesgo: "text-risk",
  revisar: "text-review",
  ok: "text-ok",
  ninguno: "text-none",
  pendiente: "text-ink",
};
const MARCA: Record<Tono, string> = {
  riesgo: "bg-risk",
  revisar: "bg-review",
  ok: "bg-ok",
  ninguno: "bg-none",
  pendiente: "border-[1.5px] border-ink",
};

export function Marca({ tono, className = "h-[9px] w-[9px]" }: { tono: Tono; className?: string }) {
  return <span aria-hidden className={`fc-marca inline-block shrink-0 rounded-full ${MARCA[tono]} ${className}`} />;
}

export function Estado({ tono, children }: { tono: Tono; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-[7px] text-[13px] font-semibold ${TEXTO[tono]}`}>
      <Marca tono={tono} />
      {children}
    </span>
  );
}

export const Chip = Estado;

export function Etiqueta({ fuerte, children }: { fuerte?: boolean; children: ReactNode }) {
  return <span className={`text-[13px] ${fuerte ? "font-semibold text-ink" : "text-muted"}`}>{children}</span>;
}

/** Marks made-up data: sample positions and CVs, simulated postings and applicants. `motivo` explains why. */
export function MarcaSimulado({ motivo }: { motivo: string }) {
  return (
    <span
      title={motivo}
      className="inline-flex shrink-0 items-center whitespace-nowrap rounded-[3px] border border-dashed border-control-border bg-surface px-1.5 py-0.5 text-[12px] font-semibold text-muted"
    >
      Simulated
      <span className="sr-only">: {motivo}</span>
    </span>
  );
}

/** A strip over a page whose whole subject is made up (a sample CV, a simulated applicant). */
export function FranjaSimulado({ motivo }: { motivo: string | null }) {
  if (!motivo) return null;
  return (
    <div className="border-b border-dashed border-control-border bg-none-tint">
      <p className="mx-auto flex max-w-6xl flex-wrap items-center gap-2 px-4 py-2 text-[13px] text-ink sm:px-7">
        <MarcaSimulado motivo={motivo} />
        {motivo}
      </p>
    </div>
  );
}

export const TONO_VEREDICTO: Record<ResultadoCheck["veredicto"], Tono> = {
  Consistente: "ok",
  Revisar: "revisar",
  "Alto riesgo": "riesgo",
};

/** The verdict values are stored data (Spanish); this is how they read in the UI. */
export const NOMBRE_VEREDICTO: Record<ResultadoCheck["veredicto"], string> = {
  Consistente: "Consistent",
  Revisar: "Review",
  "Alto riesgo": "High risk",
};

export function ChipVeredicto({ veredicto }: { veredicto: ResultadoCheck["veredicto"] | null }) {
  if (!veredicto) return <Estado tono="ninguno">Not checked</Estado>;
  return <Estado tono={TONO_VEREDICTO[veredicto]}>{NOMBRE_VEREDICTO[veredicto]}</Estado>;
}

const PRIORIDAD: Record<Prioridad["nivel"], { tono: Tono; texto: string }> = {
  alta: { tono: "riesgo", texto: "Validate first" },
  media: { tono: "revisar", texto: "Validate" },
  baja: { tono: "ok", texto: "Ready" },
  sin_comprobar: { tono: "ninguno", texto: "Check" },
};

export function ChipPrioridad({ nivel }: { nivel: Prioridad["nivel"] }) {
  const p = PRIORIDAD[nivel];
  return <Estado tono={p.tono}>{p.texto}</Estado>;
}

export function Miga({ pasos }: { pasos: { href?: string; texto: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-[13px] text-muted">
      {pasos.map((p, i) => (
        <span key={i} className="flex items-center gap-1">
          {i > 0 && <span aria-hidden>/</span>}
          {p.href ? (
            <Link href={p.href} className="-ml-1.5 inline-flex min-h-11 items-center px-1.5 font-medium text-accent hover:underline">
              {p.texto}
            </Link>
          ) : (
            <span className="px-1.5">{p.texto}</span>
          )}
        </span>
      ))}
    </nav>
  );
}

export function Cargando({ texto = "Loading…" }: { texto?: string }) {
  return <p className="py-16 text-center text-sm text-muted">{texto}</p>;
}

export function Aviso({ tono = "riesgo", children }: { tono?: "riesgo" | "revisar"; children: ReactNode }) {
  const color = tono === "riesgo" ? "bg-risk-tint text-risk" : "bg-review-tint text-review";
  return (
    <p role="alert" className={`flex items-baseline gap-2 rounded-control px-3 py-2.5 text-sm ${color}`}>
      <Marca tono={tono} className="h-2 w-2 translate-y-[-1px]" />
      <span>{children}</span>
    </p>
  );
}

export function Spinner() {
  return <span aria-hidden className="inline-block h-3.5 w-3.5 rounded-full border-2 border-rule border-t-ink motion-safe:animate-spin" />;
}

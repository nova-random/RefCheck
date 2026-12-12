// Shared pieces of the Fast check style. The rules behind every value are in DESIGN.md.
import Link from "next/link";
import type { ReactNode } from "react";
import type { Prioridad } from "@/lib/priority";
import type { ResultadoCheck } from "@/lib/types";

const transicion = "transition-colors duration-[120ms] ease-out";

// The one pill on a screen: the main action.
export const btn1 = `inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-accent px-5 text-[15px] font-semibold text-white hover:bg-accent-hover disabled:opacity-40 ${transicion}`;
export const btn2 = `inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-control border border-control-border bg-surface px-4 text-sm font-semibold text-ink hover:bg-none-tint disabled:opacity-40 ${transicion}`;
export const enlace = "inline-flex min-h-11 items-center text-sm font-medium text-accent hover:underline";
export const tarjeta = "rounded-panel border border-rule bg-surface";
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
  return <span aria-hidden className={`inline-block shrink-0 rounded-[1px] ${MARCA[tono]} ${className}`} />;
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

export const TONO_VEREDICTO: Record<ResultadoCheck["veredicto"], Tono> = {
  Consistente: "ok",
  Revisar: "revisar",
  "Alto riesgo": "riesgo",
};

export function ChipVeredicto({ veredicto }: { veredicto: ResultadoCheck["veredicto"] | null }) {
  if (!veredicto) return <Estado tono="ninguno">Sin comprobar</Estado>;
  return <Estado tono={TONO_VEREDICTO[veredicto]}>{veredicto}</Estado>;
}

const PRIORIDAD: Record<Prioridad["nivel"], { tono: Tono; texto: string }> = {
  alta: { tono: "riesgo", texto: "Validar primero" },
  media: { tono: "revisar", texto: "Validar" },
  baja: { tono: "ok", texto: "Listo" },
  sin_comprobar: { tono: "ninguno", texto: "Comprobar" },
};

export function ChipPrioridad({ nivel }: { nivel: Prioridad["nivel"] }) {
  const p = PRIORIDAD[nivel];
  return <Estado tono={p.tono}>{p.texto}</Estado>;
}

export function Miga({ pasos }: { pasos: { href?: string; texto: string }[] }) {
  return (
    <nav aria-label="Ruta" className="flex flex-wrap items-center gap-1 text-[13px] text-muted">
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

export function Cargando({ texto = "Cargando…" }: { texto?: string }) {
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

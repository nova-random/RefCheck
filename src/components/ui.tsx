// Small shared pieces, following the design canvas: warm grey background, white cards, one dark
// primary button, colour only for meaning (red = high risk, amber = review, green = consistent).
import Link from "next/link";
import type { ReactNode } from "react";
import type { Prioridad } from "@/lib/priority";
import type { ResultadoCheck } from "@/lib/types";

export const btn1 =
  "inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-[10px] bg-zinc-900 px-4 text-sm font-semibold text-white hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700";
export const btn2 =
  "inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-[10px] border border-zinc-300 bg-white px-3.5 text-sm font-semibold text-zinc-900 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700";
export const enlace =
  "inline-flex min-h-11 items-center text-sm font-semibold text-blue-800 hover:text-blue-950 focus-visible:outline-2 focus-visible:outline-blue-700";
export const tarjeta = "rounded-xl border border-stone-200 bg-white";
export const campo =
  "min-h-11 w-full rounded-[10px] border border-zinc-300 bg-white px-3 py-2 text-[15px] text-zinc-900 placeholder:text-zinc-400 focus-visible:outline-2 focus-visible:outline-blue-700";
export const etiquetaSeccion = "text-xs font-semibold uppercase tracking-wide text-zinc-500";

const TONOS = {
  rojo: "bg-red-50 text-red-800",
  ambar: "bg-amber-50 text-amber-800",
  verde: "bg-emerald-50 text-emerald-800",
  gris: "bg-stone-100 text-zinc-600",
  azul: "bg-blue-50 text-blue-800",
} as const;
const PUNTOS = {
  rojo: "bg-red-600",
  ambar: "bg-amber-500",
  verde: "bg-emerald-600",
  gris: "bg-zinc-400",
  azul: "bg-blue-700",
} as const;
export type Tono = keyof typeof TONOS;

export function Chip({ tono, children, punto = true }: { tono: Tono; children: ReactNode; punto?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[13px] font-semibold ${TONOS[tono]}`}>
      {punto && <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${PUNTOS[tono]}`} />}
      {children}
    </span>
  );
}

/** Marks made-up data: sample positions and CVs, simulated postings and applicants. `motivo` explains why. */
export function MarcaSimulado({ motivo }: { motivo: string }) {
  return (
    <span
      title={motivo}
      className="inline-flex shrink-0 items-center whitespace-nowrap rounded-md border border-dashed border-violet-300 bg-violet-50 px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-violet-700"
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
    <div className="border-b border-dashed border-violet-300 bg-violet-50">
      <p className="mx-auto flex max-w-6xl flex-wrap items-center gap-2 px-6 py-2 text-[13px] text-violet-900">
        <MarcaSimulado motivo={motivo} />
        {motivo}
      </p>
    </div>
  );
}

export const TONO_VEREDICTO: Record<ResultadoCheck["veredicto"], Tono> = {
  Consistente: "verde",
  Revisar: "ambar",
  "Alto riesgo": "rojo",
};

/** The verdict values are stored data (Spanish); this is how they read in the UI. */
export const NOMBRE_VEREDICTO: Record<ResultadoCheck["veredicto"], string> = {
  Consistente: "Consistent",
  Revisar: "Review",
  "Alto riesgo": "High risk",
};

export function ChipVeredicto({ veredicto }: { veredicto: ResultadoCheck["veredicto"] | null }) {
  if (!veredicto) return <Chip tono="gris">Not checked</Chip>;
  return <Chip tono={TONO_VEREDICTO[veredicto]}>{NOMBRE_VEREDICTO[veredicto]}</Chip>;
}

const PRIORIDAD: Record<Prioridad["nivel"], { tono: Tono; texto: string }> = {
  alta: { tono: "rojo", texto: "Validate first" },
  media: { tono: "ambar", texto: "Validate" },
  baja: { tono: "verde", texto: "Ready" },
  sin_comprobar: { tono: "gris", texto: "Check" },
};

export function ChipPrioridad({ nivel }: { nivel: Prioridad["nivel"] }) {
  const p = PRIORIDAD[nivel];
  return (
    <Chip tono={p.tono} punto={false}>
      {p.texto}
    </Chip>
  );
}

export function Miga({ pasos }: { pasos: { href?: string; texto: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-sm text-zinc-500">
      {pasos.map((p, i) => (
        <span key={i} className="flex items-center gap-1">
          {i > 0 && <span aria-hidden>/</span>}
          {p.href ? (
            <Link href={p.href} className="-ml-1.5 inline-flex min-h-11 items-center px-1.5 font-medium text-blue-800 hover:text-blue-950">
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
  return <p className="py-16 text-center text-sm text-zinc-500">{texto}</p>;
}

export function Aviso({ tono = "rojo", children }: { tono?: "rojo" | "ambar"; children: ReactNode }) {
  return (
    <p role="alert" className={`rounded-[10px] px-3 py-2.5 text-sm ${tono === "rojo" ? "bg-red-50 text-red-800" : "bg-amber-50 text-amber-900"}`}>
      {children}
    </p>
  );
}

export function Spinner() {
  return <span aria-hidden className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-zinc-300 border-t-zinc-700" />;
}

// Shared pieces of the RefCheck style. The rules behind every value are in DESIGN.md.
import Link from "next/link";
import type { ReactNode } from "react";
import type { Prioridad } from "@/lib/priority";
import type { ResultadoCheck } from "@/lib/types";

const transicion = "transition-colors duration-[120ms] ease-out";

// Pill buttons: the main action is solid black, the rest a quiet outline.
export const btn1 = `inline-flex min-h-9 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-ink px-4 text-[14px] font-medium text-surface hover:bg-ink/85 disabled:opacity-40 ${transicion}`;
export const btn2 = `inline-flex min-h-9 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-surface px-4 text-[14px] font-medium text-ink shadow-btn hover:bg-side disabled:opacity-40 ${transicion}`;
export const enlace = "inline-flex min-h-8 items-center text-[14px] text-accent hover:underline";
export const tarjeta = "rounded-panel border border-transparent bg-surface";
export const campo =
  "min-h-9 w-full rounded-control border-0 bg-surface px-3 py-1 text-[14px] text-ink shadow-btn placeholder:text-muted/80";
export const etiquetaSeccion = "text-[13px] font-semibold text-ink";

// Type scale.
export const tVeredicto = "text-[40px] max-[699px]:text-[30px] font-semibold tracking-[-0.02em] leading-none";
export const tTitulo = "text-[40px] max-sm:text-[30px] font-semibold tracking-[-0.022em] leading-[1.08]";
export const tSeccion = "text-[24px] font-semibold tracking-[-0.015em]";
export const tFila = "text-[14px] font-semibold";
export const tMeta = "text-[13px] text-muted";
export const num = "tabular-nums";
/** The width and padding every page of the app shares. */
export const pagina = "mx-auto flex w-full max-w-[1360px] flex-col px-4 pb-24 pt-10 sm:px-8";

// Tables: quiet header, one hairline per row, the row itself is the link.
export const tabla = "w-full border-separate border-spacing-0 text-left text-[13.5px]";
export const th = "whitespace-nowrap border-b border-rule px-3 py-3 text-[12px] font-normal text-muted first:pl-0 last:pr-0";
export const td = "border-b border-rule px-3 py-3.5 align-middle first:pl-0 last:pr-0 group-last:border-0";
export const filaTabla = "group relative";

// States are meanings, never decoration (DESIGN.md §4). "pendiente": someone can settle it.
export type Tono = "riesgo" | "revisar" | "ok" | "ninguno" | "pendiente";

const INSIGNIA: Record<Tono, string> = {
  riesgo: "text-risk",
  revisar: "text-review",
  ok: "text-ok",
  ninguno: "text-muted",
  pendiente: "text-accent",
};
const MARCA: Record<Tono, string> = {
  riesgo: "bg-risk",
  revisar: "bg-review",
  ok: "bg-ok",
  ninguno: "bg-none",
  pendiente: "bg-accent",
};

export function Marca({ tono, className = "h-2 w-2" }: { tono: Tono; className?: string }) {
  return <span aria-hidden className={`fc-marca inline-block shrink-0 rounded-full ${MARCA[tono]} ${className}`} />;
}

/** A state, said in words in its own colour with a dot in front. No box around it. */
export function Estado({ tono, children }: { tono: Tono; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap text-[13px] font-medium ${INSIGNIA[tono]}`}>
      <span aria-hidden className={`h-1.5 w-1.5 shrink-0 rounded-full ${MARCA[tono]}`} />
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

/** The verdict values are stored data (Spanish); this is how they read in the UI (DESIGN.md §4 states). */
export const NOMBRE_VEREDICTO: Record<ResultadoCheck["veredicto"], string> = {
  Consistente: "Clear",
  Revisar: "Needs review",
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
          {i > 0 && <span aria-hidden>›</span>}
          {p.href ? (
            <Link href={p.href} className="-ml-1.5 inline-flex min-h-7 items-center rounded-control px-1.5 text-accent hover:underline">
              {p.texto}
            </Link>
          ) : (
            <span className="px-1.5 text-muted">{p.texto}</span>
          )}
        </span>
      ))}
    </nav>
  );
}

export function Cargando({ texto = "Loading…" }: { texto?: string }) {
  return (
    // It fades in only after a moment: a quick load shows nothing instead of a flash of "Loading…".
    <p className="fc-tarde flex items-center justify-center gap-2.5 py-20 text-sm text-muted">
      <Spinner />
      {texto}
    </p>
  );
}

export function Aviso({ tono = "riesgo", children }: { tono?: "riesgo" | "revisar"; children: ReactNode }) {
  const color = tono === "riesgo" ? "bg-risk-tint text-risk" : "bg-review-tint text-review";
  return (
    <p role="alert" className={`flex items-baseline gap-2 rounded-control px-3.5 py-2.5 text-sm font-medium ${color}`}>
      <Marca tono={tono} className="h-2 w-2 translate-y-[-1px]" />
      <span>{children}</span>
    </p>
  );
}

export function Spinner() {
  return <span aria-hidden className="inline-block h-3.5 w-3.5 rounded-full border-2 border-rule border-t-ink motion-safe:animate-spin" />;
}

const iniciales = (nombre: string) =>
  nombre
    .split(/\s+/)
    .map((x) => x[0])
    .filter(Boolean)
    .join("")
    .slice(0, 2)
    .toUpperCase();

/** A person, as their initials. With `tono`, a dot on the corner carries their verdict so a list can be scanned by colour. */
export function Avatar({ nombre, tono, lado = 36 }: { nombre: string; tono?: Tono; lado?: number }) {
  return (
    <span aria-hidden className="relative inline-flex shrink-0" style={{ width: lado, height: lado }}>
      <span
        className="flex h-full w-full items-center justify-center rounded-full bg-none-tint font-semibold text-ink"
        style={{ fontSize: Math.round(lado * 0.36) }}
      >
        {iniciales(nombre)}
      </span>
      {tono && tono !== "pendiente" && (
        <span className={`absolute -bottom-px -right-px h-[11px] w-[11px] rounded-full border-2 border-surface ${MARCA[tono]}`} />
      )}
    </span>
  );
}

/** How a job's applicants split by verdict, as one thin bar: clear, needs review, high risk, not checked. */
export function BarraVeredictos({ ok, revisar, riesgo, sin, className = "" }: { ok: number; revisar: number; riesgo: number; sin: number; className?: string }) {
  const total = ok + revisar + riesgo + sin;
  const partes = [
    { n: ok, color: "bg-ok", texto: "clear" },
    { n: revisar, color: "bg-review", texto: "need review" },
    { n: riesgo, color: "bg-risk", texto: "high risk" },
    { n: sin, color: "bg-control-border", texto: "not checked" },
  ].filter((x) => x.n > 0);
  return (
    <span
      role="img"
      aria-label={total ? partes.map((x) => `${x.n} ${x.texto}`).join(", ") : "No applicants"}
      className={`flex h-1.5 gap-0.5 overflow-hidden rounded-full ${total ? "" : "bg-side"} ${className}`}
    >
      {partes.map((x) => (
        <span key={x.texto} title={`${x.n} ${x.texto}`} className={`h-full rounded-full ${x.color}`} style={{ flexGrow: x.n, flexBasis: 0 }} />
      ))}
    </span>
  );
}

/** Tabs over a list: each one is a filter with its count; the current one is underlined in the accent. */
export function Pestanas<T extends string>({
  opciones,
  valor,
  onCambio,
  etiqueta,
}: {
  opciones: { id: T; texto: string; n?: number }[];
  valor: T;
  onCambio: (id: T) => void;
  etiqueta: string;
}) {
  return (
    <div role="tablist" aria-label={etiqueta} className="inline-flex max-w-full gap-1 self-start overflow-x-auto rounded-full bg-side p-1">
      {opciones.map((o) => {
        const on = o.id === valor;
        return (
          <button
            key={o.id}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onCambio(o.id)}
            className={`inline-flex min-h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-[14px] transition-colors duration-[120ms] ${
              on ? "bg-ink font-medium text-surface" : "text-ink hover:bg-surface/70"
            }`}
          >
            {o.texto}
            {o.n !== undefined && <span className={`text-[13px] tabular-nums ${on ? "text-surface/70" : "text-muted"}`}>{o.n}</span>}
          </button>
        );
      })}
    </div>
  );
}

/**
 * A filter as a chip. Empty, it reads "+ Label" with a dashed outline and opens its options; with a value,
 * it reads "Label: value" and a cross clears it. The options are a native select laid over the chip.
 */
export function FiltroChip({ etiqueta, valor, opciones, onCambio }: { etiqueta: string; valor: string; opciones: { id: string; texto: string }[]; onCambio: (id: string) => void }) {
  const actual = opciones.find((o) => o.id === valor);
  const base = "inline-flex min-h-7 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium";
  if (actual)
    return (
      <span className={`${base} bg-accent-tint text-accent`}>
        <span className="font-medium text-muted">{etiqueta}</span>
        {actual.texto}
        <button type="button" onClick={() => onCambio("")} aria-label={`Clear ${etiqueta}`} className="-mr-1 inline-flex h-5 w-5 items-center justify-center rounded-full hover:bg-accent/10">
          ×
        </button>
      </span>
    );
  return (
    <label className={`${base} relative bg-surface text-ink shadow-btn hover:bg-side`}>
      <span aria-hidden className="text-[14px] leading-none">+</span>
      {etiqueta}
      <select value="" onChange={(e) => onCambio(e.target.value)} aria-label={etiqueta} className="absolute inset-0 cursor-pointer opacity-0">
        <option value="" disabled>
          {etiqueta}
        </option>
        {opciones.map((o) => (
          <option key={o.id} value={o.id}>
            {o.texto}
          </option>
        ))}
      </select>
    </label>
  );
}

/** A panel that slides over the right of the page, to look at one item without leaving the list behind it. */
export function Cajon({ titulo, onCerrar, children }: { titulo: string; onCerrar: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-40" onKeyDown={(e) => e.key === "Escape" && onCerrar()}>
      <button type="button" aria-label="Close panel" onClick={onCerrar} className="absolute inset-0 cursor-default bg-black/25" />
      <div role="dialog" aria-modal="true" aria-label={titulo} className="absolute inset-y-0 right-0 flex w-full max-w-[520px] flex-col overflow-y-auto bg-surface shadow-pop sm:inset-y-3 sm:right-3 sm:rounded-panel">
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-rule bg-surface px-6 py-3">
          <span className="text-[13px] font-semibold text-muted">{titulo}</span>
          <button type="button" autoFocus onClick={onCerrar} aria-label="Close" className="inline-flex h-7 w-7 items-center justify-center rounded-control text-[16px] text-muted hover:bg-side hover:text-ink">
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

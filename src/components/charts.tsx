"use client";
// Charts for Home, in plain HTML: a line-by-line map of every CV, a funnel, segmented and stacked bars,
// ranked bars and meters. Colors follow the job they do (DESIGN.md state colours for states, an ink ramp for
// magnitude) and always sit beside a label and a figure. Every mark shows its value on hover and on keyboard focus.
import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import type { Celda } from "@/lib/dashboard";

/** State colours from DESIGN.md, the grey for "no data", and an ink ramp for magnitude (darkest = most).
 *  "Someone can confirm" is ink, like its hollow ink marker elsewhere. */
export const COLOR = {
  bien: "var(--color-ok)",
  aviso: "var(--color-review)",
  grave: "var(--color-risk)",
  neutro: "var(--color-control-border)",
  vacio: "var(--color-rule)",
  azul: "var(--color-ink)",
  azulOscuro: "var(--color-ink)",
  azulMedio: "var(--color-muted)",
  azulClaro: "var(--color-control-border)",
} as const;

export interface Parte {
  texto: string;
  valor: number;
  color: string;
  /** Text inside the fill when it fits: white, or near-black on light fills. */
  tinta?: "claro" | "oscuro";
}

const pct = (v: number, t: number) => (t ? Math.round((v / t) * 100) : 0);
const foco = "outline-offset-2 focus-visible:outline-2 focus-visible:outline-accent";

// —— tooltip: one per chart, value first ——

function useTooltip() {
  const caja = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<{ x: number; y: number; valor: string; texto: string } | null>(null);
  const mostrar = (e: { currentTarget: Element; clientX?: number; clientY?: number }, valor: string, texto: string, raton: boolean) => {
    const r = caja.current?.getBoundingClientRect();
    const m = e.currentTarget.getBoundingClientRect();
    if (!r) return;
    setTip({ x: (raton ? e.clientX! : m.left + m.width / 2) - r.left, y: (raton ? e.clientY! : m.top) - r.top, valor, texto });
  };
  const marca = (valor: string, texto: string) => ({
    tabIndex: 0,
    "aria-label": `${texto}: ${valor}`,
    onPointerMove: (e: React.PointerEvent) => mostrar(e, valor, texto, true),
    onPointerLeave: () => setTip(null),
    onFocus: (e: React.FocusEvent) => mostrar(e, valor, texto, false),
    onBlur: () => setTip(null),
  });
  const globo = tip && (
    <div
      role="presentation"
      className="pointer-events-none absolute z-20 flex max-w-64 -translate-x-1/2 -translate-y-[calc(100%+12px)] flex-col gap-0.5 rounded-panel bg-ink px-3 py-2 text-white"
      style={{ left: tip.x, top: tip.y }}
    >
      <span className="text-[13px] font-semibold tabular-nums">{tip.valor}</span>
      <span className="text-xs leading-snug text-muted">{tip.texto}</span>
    </div>
  );
  return { caja, marca, globo };
}

// —— legend: name and figure for every part, so it doubles as the table view ——

export function Leyenda({ partes }: { partes: { texto: string; color: string; valor?: number }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1.5">
      {partes.map((p) => (
        <li key={p.texto} className="flex items-center gap-1.5 text-xs text-muted">
          <span
            aria-hidden
            className={`h-2 w-2 shrink-0 rounded-[2px] ${p.color === "transparent" ? "border border-dashed border-control-border" : ""}`}
            style={{ background: p.color }}
          />
          {p.texto}
          {p.valor !== undefined && <span className="font-semibold tabular-nums text-ink">{p.valor}</span>}
        </li>
      ))}
    </ul>
  );
}

// —— one whole split into parts ——

export function BarraSegmentada({ partes, alto = 28, etiqueta }: { partes: Parte[]; alto?: number; etiqueta: string }) {
  const { caja, marca, globo } = useTooltip();
  const total = partes.reduce((a, p) => a + p.valor, 0);
  const visibles = partes.filter((p) => p.valor > 0);
  return (
    <div ref={caja} className="relative">
      <div role="group" aria-label={etiqueta} className="flex w-full gap-[2px]" style={{ height: alto }}>
        {total === 0 ? (
          <div className="h-full w-full rounded-control bg-none-tint" />
        ) : (
          visibles.map((p, i) => {
            const ancho = (p.valor / total) * 100;
            return (
              <div
                key={p.texto}
                {...marca(`${p.valor} · ${pct(p.valor, total)}%`, p.texto)}
                className={`flex h-full min-w-[6px] items-center px-2 transition-[filter] duration-150 hover:brightness-110 ${foco} ${i === 0 ? "rounded-l-md" : ""} ${
                  i === visibles.length - 1 ? "rounded-r-md" : ""
                }`}
                style={{ width: `${ancho}%`, background: p.color }}
              >
                {alto >= 24 && ancho >= 12 && (
                  <span className={`text-xs font-semibold tabular-nums ${p.tinta === "oscuro" ? "text-ink" : "text-white"}`}>{pct(p.valor, total)}%</span>
                )}
              </div>
            );
          })
        )}
      </div>
      {globo}
    </div>
  );
}

// —— several wholes, one row each, every row 100% ——

export function FilasApiladas({
  filas,
  partes,
  unidad,
}: {
  filas: { id: string; texto: string; href?: string; valores: number[] }[];
  partes: { texto: string; color: string }[];
  unidad: [string, string];
}) {
  const { caja, marca, globo } = useTooltip();
  return (
    <div ref={caja} className="relative flex flex-col">
      {filas.map((f) => {
        const total = f.valores.reduce((a, b) => a + b, 0);
        const visibles = f.valores.map((v, i) => ({ v, i })).filter((x) => x.v > 0);
        return (
          <div
            key={f.id}
            className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1.5 border-b border-rule py-2.5 last:border-0 sm:grid-cols-[minmax(0,9.5rem)_1fr_auto]"
          >
            {f.href ? (
              <Link href={f.href} className="truncate text-[13px] text-ink hover:text-accent">
                {f.texto}
              </Link>
            ) : (
              <span className="truncate text-[13px] text-ink">{f.texto}</span>
            )}
            <span className="text-right text-xs tabular-nums text-muted sm:order-last">
              {total} {total === 1 ? unidad[0] : unidad[1]}
            </span>
            <div role="group" aria-label={f.texto} className="col-span-2 flex h-2.5 gap-[2px] sm:col-span-1">
              {visibles.map(({ v, i }, k) => (
                <div
                  key={i}
                  {...marca(`${v} of ${total}`, `${f.texto} · ${partes[i].texto}`)}
                  className={`h-full min-w-[5px] transition-[filter] duration-150 hover:brightness-110 ${foco} ${k === 0 ? "rounded-l-full" : ""} ${
                    k === visibles.length - 1 ? "rounded-r-full" : ""
                  }`}
                  style={{ width: `${(v / total) * 100}%`, background: partes[i].color }}
                />
              ))}
            </div>
          </div>
        );
      })}
      {globo}
    </div>
  );
}

// —— magnitude: thin bars over a quiet track, value at the end ——

export function BarrasOrdenadas({ barras, color = COLOR.azul }: { barras: { texto: string; valor: number; nota?: string }[]; color?: string }) {
  const { caja, marca, globo } = useTooltip();
  const max = Math.max(1, ...barras.map((b) => b.valor));
  return (
    <div ref={caja} className="relative flex flex-col gap-3">
      {barras.map((b) => (
        <div key={b.texto} className="flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between gap-3">
            <span className="truncate text-[13px] text-ink">{b.texto}</span>
            <span className="shrink-0 text-[13px] tabular-nums">
              {b.nota && <span className="mr-2 text-xs text-muted">{b.nota}</span>}
              <span className="font-semibold text-ink">{b.valor}</span>
            </span>
          </div>
          <div className="h-1.5 rounded-[1px] bg-none-tint">
            <div
              {...marca(String(b.valor), b.nota ? `${b.texto} · ${b.nota}` : b.texto)}
              className={`h-full rounded-[1px] transition-[filter] duration-150 hover:brightness-110 ${foco}`}
              style={{ width: `${(b.valor / max) * 100}%`, background: color }}
            />
          </div>
        </div>
      ))}
      {globo}
    </div>
  );
}

// —— a funnel: each step against the first, with what was lost on the way ——

export function Embudo({ pasos }: { pasos: { texto: string; valor: number }[] }) {
  const { caja, marca, globo } = useTooltip();
  const base = Math.max(1, pasos[0]?.valor ?? 1);
  return (
    <div ref={caja} className="relative flex flex-col">
      {pasos.map((p, i) => {
        const perdidos = i > 0 ? pasos[i - 1].valor - p.valor : 0;
        return (
          <div key={p.texto} className="flex flex-col">
            {i > 0 && (
              <div className="flex h-5 items-center gap-2 pl-3">
                <span aria-hidden className="h-full w-px bg-rule" />
                {perdidos > 0 && <span className="text-[11px] tabular-nums text-muted">−{perdidos}</span>}
              </div>
            )}
            <div className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1">
              <span className="text-[13px] text-ink">{p.texto}</span>
              <span className="text-[13px] tabular-nums">
                <span className="font-semibold text-ink">{p.valor}</span>
                {i > 0 && <span className="ml-1.5 text-xs text-muted">{pct(p.valor, base)}%</span>}
              </span>
              <div className="col-span-2 h-2.5 rounded-[1px] bg-none-tint">
                {p.valor > 0 && (
                  <div
                    {...marca(`${p.valor} · ${pct(p.valor, base)}% of CVs`, p.texto)}
                    className={`h-full rounded-[1px] transition-[filter] duration-150 hover:brightness-110 ${foco}`}
                    style={{ width: `${(p.valor / base) * 100}%`, background: i === 0 ? COLOR.azulOscuro : COLOR.azulMedio }}
                  />
                )}
              </div>
            </div>
          </div>
        );
      })}
      {globo}
    </div>
  );
}

// —— every CV, line by line ——

export const COLOR_CELDA: Record<Celda["estado"], string> = {
  confirmada: COLOR.bien,
  corroborable: COLOR.azul,
  no_verificable: COLOR.neutro,
  contradicha: COLOR.grave,
  sin_comprobar: "transparent",
};

export const NOMBRE_CELDA: Record<Celda["estado"], string> = {
  confirmada: "Confirmed",
  corroborable: "Someone can confirm",
  no_verificable: "Couldn't verify",
  contradicha: "Contradicted",
  sin_comprobar: "Not checked yet",
};

export function MatrizLineas({
  filas,
}: {
  filas: { id: string; nombre: string; trabajo: string; href: string; celdas: Celda[]; fin: ReactNode }[];
}) {
  const { caja, marca, globo } = useTooltip();
  return (
    <div ref={caja} className="relative">
      <ul className="flex flex-col">
        {filas.map((f) => (
          <li
            key={f.id}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 border-b border-rule py-2.5 last:border-0 md:grid-cols-[minmax(0,12rem)_1fr_auto]"
          >
            <Link href={f.href} className="flex min-w-0 flex-col hover:text-accent">
              <span className="truncate text-sm font-semibold">{f.nombre}</span>
              <span className="truncate text-xs text-muted">{f.trabajo}</span>
            </Link>
            <div className="md:order-last">{f.fin}</div>
            <div role="group" aria-label={`${f.nombre}'s CV lines`} className="col-span-2 flex flex-wrap gap-[3px] md:col-span-1">
              {f.celdas.length === 0 ? (
                <span className="text-xs text-muted">No jobs read from the CV</span>
              ) : (
                f.celdas.map((c, i) => (
                  <span
                    key={i}
                    {...marca(NOMBRE_CELDA[c.estado], `${c.puesto} at ${c.empresa} · ${c.periodo}`)}
                    className={`h-[18px] w-[26px] rounded-[4px] transition-transform duration-150 hover:-translate-y-px ${foco} ${
                      c.estado === "sin_comprobar" ? "border border-dashed border-control-border" : ""
                    }`}
                    style={{ background: COLOR_CELDA[c.estado] }}
                  />
                ))
              )}
            </div>
          </li>
        ))}
      </ul>
      {globo}
    </div>
  );
}

// —— a ratio against its whole ——

export function Medidor({ valor, de, color = COLOR.azul }: { valor: number; de: number; color?: string }) {
  return (
    <div aria-hidden className="h-1 w-full overflow-hidden rounded-[1px] bg-none-tint">
      <div className="h-full rounded-[1px]" style={{ width: `${de ? Math.min(100, (valor / de) * 100) : 0}%`, background: color }} />
    </div>
  );
}

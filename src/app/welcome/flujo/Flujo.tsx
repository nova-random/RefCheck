"use client";
// The landing's flow animation, drawn like the whiteboard sketch it came from. The job and its CVs on the
// left, the open CV in the middle (work, education, languages), then the sources a claim falls through:
// the RefCheck database, RefCheck agents and a reference call. When the agents ask the
// official register that can settle a claim, their box grows downward to show it. An arrow runs from the claim to whoever is
// answering it. The three variants this was picked from are on the prototype/landing-flow-variants branch.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Avatar, Estado, type Tono } from "@/components/ui";
import { IconoAnuncio, IconoPdf } from "@/app/login/iconos";
import { SECCIONES, useGuion, type Intento, type Trabajo, type Via, type Vista } from "./guion";
import { FUENTE, IconoFuente, Respuesta, Sello, hoja, mov, pozo } from "./piezas";

export function Flujo() {
  const g = useGuion();
  return (
    <figure className="flex flex-col gap-3">
      <div aria-hidden>
        <Escena v={g.v} t={g.trabajo} />
      </div>
      <figcaption className="flex flex-wrap items-center justify-between gap-3 px-1">
        <span className="text-[13px] text-muted">A sample CV. The names and companies are made up.</span>
        {!g.quieto && (
          <button
            type="button"
            onClick={() => g.setPausa(!g.pausa)}
            className="inline-flex min-h-9 cursor-pointer items-center rounded-full bg-surface px-4 text-[13px] font-medium shadow-btn hover:bg-side active:bg-side/70"
          >
            {g.pausa ? "Play the animation" : "Pause the animation"}
          </button>
        )}
      </figcaption>
    </figure>
  );
}

type Flecha = { d: string };

/**
 * The connector's path: straight out of the claim, up or down through the middle of the gap, straight
 * into the source, with rounded corners. No arrowhead: the highlighted claim and source say the direction.
 */
function codo(a: DOMRect, b: DOMRect, caja: DOMRect) {
  const x0 = Math.round(a.right - caja.left + 4);
  const y0 = Math.round(a.top + a.height / 2 - caja.top);
  const x1 = Math.round(b.left - caja.left - 2);
  // Level with the source's name, not the middle of a box that may have grown.
  const y1 = Math.round(b.top + Math.min(b.height / 2, 28) - caja.top);
  const xm = Math.round((x0 + x1) / 2);
  const dy = y1 - y0;
  if (Math.abs(dy) < 2) return `M${x0},${y0} H${x1}`;
  const s = Math.sign(dy);
  const r = Math.max(1, Math.min(10, Math.abs(dy) / 2, (x1 - x0) / 4));
  return `M${x0},${y0} H${xm - r} Q${xm},${y0} ${xm},${y0 + s * r} V${y1 - s * r} Q${xm},${y1} ${xm + r},${y1} H${x1}`;
}

function Escena({ v, t }: { v: Vista; t: Trabajo }) {
  const raiz = useRef<HTMLDivElement>(null);
  const filas = useRef<(HTMLLIElement | null)[]>([]);
  const fuentes = useRef<Partial<Record<Via, HTMLDivElement | null>>>({});
  const [flechas, setFlechas] = useState<Flecha[]>([]);

  const l = v.activa >= 0 ? v.lineas[v.activa] : null;
  const destino: Via | null = l?.via ?? null;
  const enCurso = v.enCurso >= 0 ? v.lineas[v.enCurso] : null;
  const registro = enCurso?.registro ? { ...t.lineas[v.enCurso].registro!, intento: enCurso.registro } : null;
  // The last register asked stays in the box while it folds back up.
  const ultima = [...t.orden].reverse().find((i) => v.lineas[i].registro);
  const ultimoRegistro = ultima === undefined ? null : { ...t.lineas[ultima].registro!, intento: v.lineas[ultima].registro! };

  // The arrow, in the scene's own coordinates: claim → the source answering it. Measured on every frame,
  // because the boxes it joins keep moving for a moment after each step (the agents box folding, the CV
  // growing), and an arrow measured once would point where they were.
  const objetivo = useRef<{ activa: number; destino: Via | null }>({ activa: -1, destino: null });
  useLayoutEffect(() => {
    objetivo.current = { activa: v.activa, destino };
  });
  useEffect(() => {
    let id = 0;
    const medir = () => {
      const caja = raiz.current?.getBoundingClientRect();
      const { activa, destino: d } = objetivo.current;
      const fila = activa >= 0 ? filas.current[activa] : null;
      const fuente = d ? fuentes.current[d] : null;
      const nuevas: Flecha[] = [];
      if (caja && fila && fuente) {
        const a = fila.getBoundingClientRect();
        const b = fuente.getBoundingClientRect();
        nuevas.push({ d: codo(a, b, caja) });
      }
      setFlechas((p) => (p.length === nuevas.length && p.every((f, k) => f.d === nuevas[k].d) ? p : nuevas));
      id = requestAnimationFrame(medir);
    };
    id = requestAnimationFrame(medir);
    return () => cancelAnimationFrame(id);
  }, []);

  return (
    <div
      ref={raiz}
      className={`${pozo} grid gap-4 md:grid-cols-[150px_minmax(0,1fr)_230px] md:gap-8 lg:grid-cols-[150px_minmax(0,1fr)_250px] lg:gap-10`}
    >
      {/* 1. The job and its CVs. */}
      <div className="flex flex-col gap-3">
        <div className={`${hoja} p-4`}>
          <p className="flex items-center gap-1.5 text-[12px] text-muted">
            <IconoAnuncio className="h-4 w-4 text-ink" /> Job posting
          </p>
          <p className="mt-1.5 text-[15px] font-semibold leading-tight">{t.titulo}</p>
          <p className="text-[12px] text-muted">{t.lugar}</p>
        </div>
        <ul className="grid grid-cols-2 gap-2 md:flex md:flex-col md:gap-1">
          {v.cola.map((a) => (
            <li
              key={a.archivo}
              className={`flex items-center gap-2 rounded-control px-2 py-1.5 ${mov} ${a.llegado ? "translate-y-0 opacity-100" : "-translate-y-3 opacity-0"} ${
                a.fuera ? "bg-accent-tint" : ""
              }`}
            >
              <IconoPdf className={`h-5 w-5 ${a.fuera ? "text-accent" : ""}`} />
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-[12px]">{a.archivo}</span>
                {a.veredicto ? <Sello veredicto={a.veredicto} /> : <span className="text-[12px] text-muted">{a.fuera ? "Open" : "Waiting"}</span>}
              </span>
            </li>
          ))}
        </ul>
      </div>

      {/* 2. The open CV, by section. */}
      <div className="relative">
        <div
          className={`${hoja} relative z-[1] origin-left p-5 ${mov} ${
            v.abierto ? "scale-100 opacity-100" : v.cerrado ? "scale-[0.96] opacity-100" : "scale-[0.6] opacity-0"
          }`}
        >
          <p className="flex items-center gap-1.5 text-[12px] text-muted">
            <IconoPdf className="h-4 w-4 text-ink" /> {t.archivo}
          </p>
          <p className="mt-1 text-[19px] font-semibold tracking-[-0.01em]">{t.nombre}</p>
          <p className="text-[13px] text-muted">{t.puesto}</p>
          <div className={`mt-2 flex flex-col gap-3 ${mov} ${v.cerrado ? "opacity-30" : "opacity-100"}`}>
            {SECCIONES.map((s) => (
              <section key={s}>
                <h3 className="border-b border-rule pb-1.5 pt-2 text-[15px] font-semibold tracking-[-0.01em]">{s}</h3>
                <ol className="divide-y divide-rule">
                  {t.lineas.map((x, i) =>
                    x.seccion !== s ? null : (
                      <Fila
                        key={`${t.archivo}-${i}`}
                        ref={(el) => {
                          filas.current[i] = el;
                        }}
                        texto={x.texto}
                        fechas={x.fechas}
                        e={v.lineas[i]}
                      />
                    ),
                  )}
                </ol>
              </section>
            ))}
          </div>
          {/* The verdict lands on the closed CV. */}
          <div className={`absolute inset-0 flex items-center justify-center ${mov} ${v.sello ? "scale-100 opacity-100" : "scale-110 opacity-0"}`}>
            {v.sello && (
              <div className="flex flex-col items-center gap-2 rounded-panel bg-surface px-8 py-6 text-center shadow-[0_12px_32px_-16px_rgb(0_0_0/0.3)]">
                <Sello veredicto={v.sello} grande />
                <p className="max-w-[240px] text-[13px] text-muted">{t.motivo}</p>
              </div>
            )}
          </div>
        </div>
        {!v.abierto && !v.cerrado && (
          <div className="absolute inset-0 flex items-center justify-center rounded-panel border border-dashed border-control-border">
            <p className="text-[13px] text-muted">{v.paso === "anuncio" ? "Waiting for CVs" : "Next CV"}</p>
          </div>
        )}
      </div>

      {/* 3. The sources, in the order a claim falls through them. */}
      <div className="flex flex-col gap-3">
        {(["db", "agentes", "ref"] as const).map((via) => {
          const activo = destino === via || (via === "ref" && v.ref.visible) || (via === "db" && v.ref.fase === "busca" && !v.ref.encontrado);
          const respuesta = l?.intentos[via];
          return (
            <div key={via} className="flex flex-col gap-3">
              <div
                ref={(el) => {
                  fuentes.current[via] = el;
                }}
                className={`rounded-panel p-4 ${mov} ${activo ? "bg-accent-tint" : "bg-surface"}`}
              >
                <div className="flex items-center gap-2.5">
                  <span className={activo ? "text-accent" : "text-ink"}>
                    <IconoFuente via={via} />
                  </span>
                  <span className="flex min-w-0 flex-col">
                    <span className="text-[14px] font-semibold">{FUENTE[via].nombre}</span>
                    <span className="text-[12px] leading-snug text-muted">{FUENTE[via].detalle}</span>
                  </span>
                </div>
                {respuesta && via !== "ref" && (
                  <p className="mt-2">
                    <Respuesta intento={respuesta} via={via} />
                  </p>
                )}
                {via === "ref" && v.ref.visible && <Llamada v={v} t={t} />}
                {/* When the agents ask an official register, their box grows downward to show it. */}
                {via === "agentes" && (
                  <div className={`grid transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none ${registro ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
                    <div className="overflow-hidden">{ultimoRegistro && <TarjetaRegistro {...(registro ?? ultimoRegistro)} />}</div>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <svg aria-hidden className="pointer-events-none absolute inset-0 hidden h-full w-full overflow-visible md:block">
        {flechas.map((f, k) => (
          <path key={k} d={f.d} fill="none" strokeWidth={1.5} strokeLinejoin="round" className="stroke-accent" />
        ))}
      </svg>
    </div>
  );
}

function Fila({ texto, fechas, e, ref }: { texto: string; fechas: string; e: Vista["lineas"][number]; ref: (el: HTMLLIElement | null) => void }) {
  return (
    <li ref={ref} className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-control px-2 py-2 ${mov} ${e.fase === "activa" ? "bg-accent-tint" : ""}`}>
      <span className="min-w-0">
        <span className={`block text-[14px] leading-snug ${e.fase === "espera" ? "text-muted" : "text-ink"}`}>{texto}</span>
        {(fechas || e.nota) && (
          <span className="block truncate text-[12px] text-muted">
            <span className="tabular-nums">{fechas}</span>
            {e.nota && `${fechas ? " · " : ""}${e.nota}`}
          </span>
        )}
      </span>
      {e.fase === "hecha" && e.tono ? (
        <Estado tono={e.tono}>{e.tono === "ok" ? "Confirmed" : "Rejected"}</Estado>
      ) : e.fase === "activa" ? (
        <Estado tono={e.tono ?? "pendiente"}>{e.via ? "Checking" : "Unsettled"}</Estado>
      ) : null}
    </li>
  );
}

/** A building with columns: an official register. */
function IconoRegistro({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="square" aria-hidden className={`shrink-0 ${className}`}>
      <path d="M3 9.5 12 4l9 5.5zM4 20h16M6 10.5v7M10 10.5v7M14 10.5v7M18 10.5v7" />
    </svg>
  );
}

const REGISTRO: Record<Intento, { tono: Tono; texto: string }> = {
  pregunta: { tono: "pendiente", texto: "Checking" },
  ok: { tono: "ok", texto: "Found, it matches" },
  riesgo: { tono: "riesgo", texto: "Doesn't match" },
  no: { tono: "ninguno", texto: "Nothing on record" },
};

function TarjetaRegistro({ nombre, detalle, intento }: { nombre: string; detalle: string; intento: Intento }): ReactNode {
  const r = REGISTRO[intento];
  return (
    <div className="mt-3 rounded-control bg-surface p-3">
      <div className="flex items-center gap-2.5">
        <span className={intento === "pregunta" ? "text-accent" : "text-ink"}>
          <IconoRegistro />
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="text-[14px] font-semibold leading-tight">{nombre}</span>
          <span className="text-[12px] leading-snug text-muted">{detalle}</span>
        </span>
      </div>
      <p className="mt-2">
        <Estado tono={r.tono}>{r.texto}</Estado>
      </p>
    </div>
  );
}

function Llamada({ v, t }: { v: Vista; t: Trabajo }) {
  const r = t.referente;
  return (
    <div className="mt-3 flex flex-col gap-2 border-t border-accent/15 pt-3">
      {!v.ref.encontrado ? (
        <Estado tono="pendiente">Finding who worked with {t.nombre.split(" ")[0]}</Estado>
      ) : (
        <div className="flex items-center gap-2.5">
          <Avatar nombre={r.nombre} lado={30} />
          <span className="flex min-w-0 flex-col">
            <span className="text-[13px] font-semibold">{r.nombre}</span>
            <span className="text-[12px] leading-snug text-muted">{r.relacion}</span>
          </span>
        </div>
      )}
      {v.ref.fase === "llama" && <Estado tono="pendiente">Our agent is calling {r.nombre}</Estado>}
      {v.ref.mensajes >= 1 && <p className="self-end rounded-control bg-surface px-2.5 py-1.5 text-[12px] leading-snug">{r.pregunta}</p>}
      {v.ref.mensajes >= 2 && <p className="self-start rounded-control bg-surface px-2.5 py-1.5 text-[12px] leading-snug">“{r.respuesta}”</p>}
      {v.ref.fase === "analiza" && !v.ref.hallazgo && <Estado tono="pendiente">Reading the call</Estado>}
      {v.ref.hallazgo && <Estado tono="ok">{r.hallazgo}</Estado>}
    </div>
  );
}

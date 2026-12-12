"use client";
// Prototype: three structurally different ways to add candidates, switchable with ?variant=.
// A · Bandeja: applicants already waiting in your platforms come first.
// B · Un solo hueco: one big target for anything (files, pasted text); platforms underneath.
// C · En directo: add on the left, the position's validation queue reorders live on the right.
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { FromAts } from "@/components/FromAts";
import { btn1, btn2, ChipPrioridad, enlace, etiquetaSeccion, Spinner, tarjeta } from "@/components/ui";
import type { Posicion } from "@/lib/positions";
import { prioridad, type Prioridad } from "@/lib/priority";
import { AVISO_CONSENTIMIENTO, EjemploRed, FilaEnvio, PegarTexto, useElegir, useSoltar } from "./parts";
import type { useAdd } from "./useAdd";

type Add = ReturnType<typeof useAdd>;
interface Props {
  posicion: Posicion;
  add: Add;
}

function Recibidos({ posicion, add, titulo = "Recibidos ahora", compacta }: Props & { titulo?: string; compacta?: boolean }) {
  if (!add.envios.length) return null;
  const listos = add.envios.filter((e) => e.estado === "listo").length;
  return (
    <section aria-label={titulo} className="flex flex-col">
      <div className="flex items-baseline justify-between gap-2 pb-1">
        <h2 className={etiquetaSeccion}>{titulo}</h2>
        <span className="text-[13px] text-zinc-500">
          {listos} de {add.envios.length} comprobados
        </span>
      </div>
      <ul>
        {add.envios.map((e) => (
          <FilaEnvio key={e.clave} e={e} posId={posicion.id} requisitos={posicion.requisitos} compacta={compacta} />
        ))}
      </ul>
      {listos > 0 && (
        <Link href={`/positions/${posicion.id}`} className={`${btn2} mt-2 self-start`}>
          Ver el orden de validación
        </Link>
      )}
    </section>
  );
}

// —— A · Bandeja ——

export function VariantInbox({ posicion, add }: Props) {
  const { input, abrir } = useElegir(add.subir);
  const soltar = useSoltar(add.subir);
  const [demo, setDemo] = useState(false);
  return (
    <div className="flex flex-col gap-5">
      <section aria-labelledby="bandeja" className={`${tarjeta} flex flex-col gap-4 p-5`}>
        <div className="flex flex-col gap-1">
          <h2 id="bandeja" className="text-lg font-bold">
            Inscritos esperando en tus plataformas
          </h2>
          <p className="text-sm text-zinc-600">Tráelos de una vez: cada CV se comprueba al llegar.</p>
        </div>
        <FromAts posicion={posicion} onTraer={add.traerAts} forma="lateral" inicial="greenhouse" />
      </section>

      <div
        {...soltar.props}
        className={`grid grid-cols-1 gap-4 rounded-xl border-2 border-dashed p-5 md:grid-cols-[1fr_1.4fr] ${
          soltar.encima ? "border-blue-700 bg-blue-50" : "border-stone-300 bg-white"
        }`}
      >
        {input}
        <div className="flex flex-col items-start gap-2">
          <span className="text-sm font-semibold">¿Te llegó un CV por otro lado?</span>
          <span className="text-sm text-zinc-600">Arrastra aquí los PDF o elígelos.</span>
          <button onClick={abrir} className={btn2}>
            Elegir archivos
          </button>
          <button onClick={() => setDemo((x) => !x)} className={`${enlace} min-h-0 text-zinc-600`}>
            {demo ? "Ocultar el CV de ejemplo" : "Usar un CV de ejemplo de la red"}
          </button>
        </div>
        <PegarTexto onEnviar={add.enviarTexto} filas={4} etiqueta="O escribe o pega lo que sepas del candidato" />
      </div>
      {demo && (
        <div className={`${tarjeta} p-5`}>
          <EjemploRed onAnadir={add.enviarEjemplo} />
        </div>
      )}

      <Recibidos posicion={posicion} add={add} />
      <p className="text-[13px] text-zinc-500">{AVISO_CONSENTIMIENTO}</p>
    </div>
  );
}

// —— B · Un solo hueco ——

export function VariantDrop({ posicion, add }: Props) {
  const { input, abrir } = useElegir(add.subir);
  const soltar = useSoltar(add.subir);
  const [texto, setTexto] = useState("");
  const [fuentes, setFuentes] = useState(false);

  // Paste anywhere: files from the clipboard, or the text of a CV.
  useEffect(() => {
    const alPegar = (e: ClipboardEvent) => {
      const dentro = (e.target as HTMLElement | null)?.closest("input, textarea, select");
      if (dentro) return;
      const fs = [...(e.clipboardData?.files ?? [])];
      if (fs.length) {
        e.preventDefault();
        add.subir(fs);
        return;
      }
      const t = e.clipboardData?.getData("text") ?? "";
      if (t.trim().length > 80) {
        e.preventDefault();
        add.enviarTexto(t);
      }
    };
    window.addEventListener("paste", alPegar);
    return () => window.removeEventListener("paste", alPegar);
  }, [add]);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
      <div
        {...soltar.props}
        className={`flex flex-col gap-4 rounded-2xl border-2 border-dashed p-6 transition-colors sm:p-8 ${
          soltar.encima ? "border-blue-700 bg-blue-50" : "border-stone-300 bg-white"
        }`}
      >
        {input}
        <div className="flex flex-col items-center gap-1.5 text-center">
          <svg aria-hidden width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#52525B" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 15V4M8 8l4-4 4 4M4 15v4h16v-4" />
          </svg>
          <h2 className="text-xl font-bold">Suelta aquí los CV, o pégalos</h2>
          <p className="max-w-md text-sm text-zinc-600">
            PDF, uno o muchos, o el texto de un CV. También vale pegar con ⌘V en cualquier parte de la página.
          </p>
        </div>
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            add.enviarTexto(texto);
            setTexto("");
          }}
        >
          <label htmlFor="hueco" className="sr-only">
            Texto del CV
          </label>
          <textarea
            id="hueco"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            rows={texto ? 6 : 2}
            placeholder="…o escribe o pega aquí el CV"
            className="min-h-11 w-full resize-y rounded-[10px] border border-stone-200 bg-stone-50 px-3 py-2.5 text-[15px] placeholder:text-zinc-400 focus-visible:bg-white focus-visible:outline-2 focus-visible:outline-blue-700"
          />
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button type="button" onClick={abrir} className={btn1}>
              Elegir archivos
            </button>
            {texto.trim() && (
              <button type="submit" className={btn2}>
                Comprobar este texto
              </button>
            )}
          </div>
        </form>
      </div>

      <div className="flex flex-col gap-3">
        <button onClick={() => setFuentes((x) => !x)} aria-expanded={fuentes} className={`${enlace} self-center`}>
          {fuentes ? "Ocultar plataformas" : "O tráelos de Greenhouse, Lever, LinkedIn, InfoJobs…"}
        </button>
        {fuentes && (
          <div className={`${tarjeta} p-5`}>
            <FromAts posicion={posicion} onTraer={add.traerAts} forma="fichas" />
          </div>
        )}
      </div>

      <Recibidos posicion={posicion} add={add} />

      <details className="text-sm">
        <summary className={`${enlace} cursor-pointer`}>Usar un CV de ejemplo de la red</summary>
        <div className="pt-2">
          <EjemploRed onAnadir={add.enviarEjemplo} />
        </div>
      </details>
      <p className="text-center text-[13px] text-zinc-500">{AVISO_CONSENTIMIENTO}</p>
    </div>
  );
}

// —— C · En directo ——

const ORDEN: Record<Prioridad["nivel"], number> = { alta: 0, sin_comprobar: 1, media: 2, baja: 3 };

export function VariantLive({ posicion, add }: Props) {
  const { input, abrir } = useElegir(add.subir);
  const soltar = useSoltar(add.subir);
  const [modo, setModo] = useState<"archivos" | "ats" | "red">("archivos");
  const nuevos = new Set(add.envios.map((e) => e.candidato?.id).filter(Boolean));
  const enCamino = add.envios.filter((e) => e.estado === "enviando");

  const cola = useMemo(
    () =>
      posicion.candidatos
        .map((c) => ({ c, pr: prioridad(c, posicion.requisitos) }))
        .sort((a, b) => ORDEN[a.pr.nivel] - ORDEN[b.pr.nivel] || b.pr.puntos - a.pr.puntos),
    [posicion],
  );

  const MODOS = [
    { id: "archivos", texto: "PDF" },
    { id: "ats", texto: "Mi ATS o portal" },
    { id: "red", texto: "Ejemplo" },
  ] as const;

  return (
    <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[2fr_3fr]">
      <section aria-label="Añadir" className={`${tarjeta} flex flex-col gap-4 p-5 lg:sticky lg:top-4`}>
        <div role="tablist" aria-label="Cómo añadir" className="grid grid-cols-3 gap-1 rounded-[10px] bg-stone-100 p-1">
          {MODOS.map((m) => (
            <button
              key={m.id}
              role="tab"
              aria-selected={modo === m.id}
              onClick={() => setModo(m.id)}
              className={`min-h-10 rounded-lg px-2 text-sm ${modo === m.id ? "bg-white font-semibold shadow-sm" : "font-medium text-zinc-600 hover:text-zinc-900"}`}
            >
              {m.texto}
            </button>
          ))}
        </div>
        {modo === "archivos" && (
          <div
            {...soltar.props}
            className={`flex flex-col items-center gap-2.5 rounded-[10px] border-2 border-dashed px-4 py-8 text-center ${
              soltar.encima ? "border-blue-700 bg-blue-50" : "border-stone-300 bg-stone-50"
            }`}
          >
            {input}
            <span className="text-base font-semibold">Arrastra los CV aquí</span>
            <span className="text-[13px] text-zinc-500">Mira a la derecha dónde cae cada uno.</span>
            <button onClick={abrir} className={btn1}>
              Elegir archivos
            </button>
          </div>
        )}
        {modo === "ats" && <FromAts posicion={posicion} onTraer={add.traerAts} forma="fichas" />}
        {modo === "red" && <EjemploRed onAnadir={add.enviarEjemplo} />}
        <div className="border-t border-stone-100 pt-4">
          <PegarTexto onEnviar={add.enviarTexto} filas={3} etiqueta="O escribe o pega lo que sepas del candidato" />
        </div>
        <p className="text-[12px] text-zinc-500">{AVISO_CONSENTIMIENTO}</p>
      </section>

      <section aria-labelledby="cola-viva" className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="cola-viva" className="text-lg font-bold">
            Orden de validación
          </h2>
          <span className="text-[13px] text-zinc-500">{posicion.candidatos.length} candidatos</span>
        </div>
        {posicion.enfoque && <p className="text-[13px] text-zinc-600">{posicion.enfoque}</p>}
        <ol className="flex flex-col gap-2">
          {enCamino.map((e) => (
            <li key={e.clave} className={`${tarjeta} flex items-center gap-3 border-dashed px-4 py-3`}>
              <Spinner />
              <span className="text-sm font-semibold">{e.nombre}</span>
              <span className="text-[13px] text-zinc-500">· {e.origen} · comprobando…</span>
            </li>
          ))}
          {cola.map(({ c, pr }, i) => (
            <li key={c.id}>
              <Link
                href={`/positions/${posicion.id}/candidates/${c.id}`}
                className={`${tarjeta} flex items-start gap-3 px-4 py-3 hover:border-zinc-400 ${nuevos.has(c.id) ? "ring-2 ring-blue-700" : ""}`}
              >
                <span className="w-5 pt-0.5 text-right text-sm font-semibold tabular-nums text-zinc-400">{i + 1}</span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-[15px] font-semibold">{c.nombre}</span>
                    {nuevos.has(c.id) && <span className="text-[12px] font-semibold text-blue-800">Nuevo</span>}
                  </span>
                  <span className={`text-[13px] ${pr.nivel === "alta" ? "text-red-800" : "text-zinc-600"}`}>{pr.titular}</span>
                </span>
                <ChipPrioridad nivel={pr.nivel} />
              </Link>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

export const VARIANTES = [
  { clave: "a", nombre: "Bandeja", Componente: VariantInbox },
  { clave: "b", nombre: "Un solo hueco", Componente: VariantDrop },
  { clave: "c", nombre: "En directo", Componente: VariantLive },
] as const;

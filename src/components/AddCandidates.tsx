"use client";
// Add candidates to a position. Applicants already waiting in the company's ATS or job boards come first;
// below, a CV that arrived any other way (PDF, or written or pasted text). Every CV is checked on arrival.
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { FromAts } from "@/components/FromAts";
import { Aviso, btn2, Cargando, enlace, etiquetaSeccion, Miga, tarjeta } from "@/components/ui";
import { usePosicion } from "@/lib/client";
import type { Posicion } from "@/lib/positions";
import { AVISO_CONSENTIMIENTO, EjemploRed, FilaEnvio, PegarTexto, useElegir, useSoltar } from "./add/parts";
import { useAdd } from "./add/useAdd";

export function AnadirCandidatos() {
  const { id } = useParams<{ id: string }>();
  const { posicion, error, recargar } = usePosicion(id);
  const add = useAdd(id, recargar);
  const { input, abrir } = useElegir(add.subir);
  const soltar = useSoltar(add.subir);
  const [demo, setDemo] = useState(false);

  if (error)
    return (
      <main className="mx-auto w-full max-w-6xl px-6 pt-8">
        <Aviso>{error}</Aviso>
      </main>
    );
  if (!posicion) return <Cargando />;

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 pb-14 pt-5 sm:px-6">
      <div className="flex flex-col gap-2.5">
        <Miga pasos={[{ href: "/positions", texto: "Jobs" }, { href: `/positions/${id}`, texto: posicion.titulo }, { texto: "Add candidates" }]} />
        <h1 className="text-3xl font-bold tracking-tight">Add candidates</h1>
        <p className="text-[15px] text-zinc-500">Each CV is checked automatically as soon as it arrives, in a few seconds.</p>
      </div>

      <section aria-labelledby="bandeja" className={`${tarjeta} flex flex-col gap-4 p-4 sm:p-5`}>
        <div className="flex flex-col gap-1">
          <h2 id="bandeja" className="text-lg font-bold">
            Applicants waiting on your platforms
          </h2>
          <p className="text-sm text-zinc-600">Bring them in at once. Each CV is checked as it arrives.</p>
        </div>
        <FromAts posicion={posicion} onTraer={add.traerAts} />
      </section>

      <div
        {...soltar.props}
        className={`grid grid-cols-1 gap-4 rounded-xl border-2 border-dashed p-4 sm:p-5 md:grid-cols-[1fr_1.4fr] ${
          soltar.encima ? "border-blue-700 bg-blue-50" : "border-stone-300 bg-white"
        }`}
      >
        {input}
        <div className="flex flex-col items-start gap-2">
          <h2 className="text-sm font-semibold">Got a CV some other way?</h2>
          <p className="text-sm text-zinc-600">Drag PDFs here or choose them.</p>
          <button onClick={abrir} className={btn2}>
            Choose files
          </button>
          <button onClick={() => setDemo((x) => !x)} aria-expanded={demo} className={`${enlace} text-zinc-600`}>
            {demo ? "Hide the example CV" : "Use an example CV from the network"}
          </button>
        </div>
        <PegarTexto onEnviar={add.enviarTexto} filas={4} etiqueta="Or type or paste what you know about the candidate" />
      </div>
      {demo && (
        <div className={`${tarjeta} p-4 sm:p-5`}>
          <EjemploRed onAnadir={add.enviarEjemplo} />
        </div>
      )}

      <Recibidos posicion={posicion} add={add} />
      <p className="text-[13px] text-zinc-500">{AVISO_CONSENTIMIENTO}</p>
    </main>
  );
}

function Recibidos({ posicion, add }: { posicion: Posicion; add: ReturnType<typeof useAdd> }) {
  if (!add.envios.length) return null;
  const listos = add.envios.filter((e) => e.estado === "listo").length;
  return (
    <section aria-labelledby="recibidos" className="flex flex-col">
      <div className="flex items-baseline justify-between gap-2 pb-1">
        <h2 id="recibidos" className={etiquetaSeccion}>
          Just received
        </h2>
        <span aria-live="polite" className="text-[13px] text-zinc-500">
          {listos} of {add.envios.length} checked
        </span>
      </div>
      <ul>
        {add.envios.map((e) => (
          <FilaEnvio key={e.clave} e={e} posId={posicion.id} requisitos={posicion.requisitos} />
        ))}
      </ul>
      {listos > 0 && (
        <Link href={`/positions/${posicion.id}`} className={`${btn2} mt-2 self-start`}>
          See the validation order
        </Link>
      )}
    </section>
  );
}

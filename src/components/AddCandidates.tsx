"use client";
// Add candidates to a position. On wide screens two columns, so nothing needs scrolling: a CV you have (PDF,
// or written or pasted text) on the left, applicants waiting in the company's ATS or job boards on the right.
// On narrower screens the same, one under the other. Every CV is checked on arrival: one CV opens its
// profile at once (it is read there, live), several take you to the position's list while they're checked.
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { FromAts } from "@/components/FromAts";
import { Aviso, btn2, Cargando, enlace, etiquetaSeccion, Miga, tarjeta } from "@/components/ui";
import { usePosicion } from "@/lib/client";
import type { Posicion } from "@/lib/positions";
import { AVISO_CONSENTIMIENTO, EjemploRed, FilaEnvio, PegarTexto, useElegir, useSoltar } from "./add/parts";
import { useAdd } from "./add/useAdd";

export function AnadirCandidatos() {
  const { id } = useParams<{ id: string }>();
  const { posicion, error, recargar } = usePosicion(id);
  const router = useRouter();
  // Only while this page is open: leaving it before the CV is read shouldn't pull you back.
  const abierta = useRef(true);
  useEffect(() => {
    abierta.current = true;
    return () => {
      abierta.current = false;
    };
  }, []);
  const add = useAdd(id, recargar, {
    alUno: (c) => abierta.current && router.push(`/positions/${id}/candidates/${c.id}?flujo=1`),
    alVarios: () => router.push(`/positions/${id}`),
  });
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
      <div className="flex flex-col gap-2">
        <Miga pasos={[{ href: "/positions", texto: "Jobs" }, { href: `/positions/${id}`, texto: posicion.titulo }, { texto: "Add candidates" }]} />
        <h1 className="text-[40px] max-sm:text-[30px] font-semibold tracking-[-0.022em] leading-[1.08]">Add candidates</h1>
        <p className="text-[15px] text-muted">Each CV is checked automatically as soon as it arrives, in a few seconds.</p>
      </div>

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-5">
          <section aria-labelledby="subir" className={`${tarjeta} flex flex-col gap-4 p-4 sm:p-5`}>
            <h2 id="subir" className="text-lg font-semibold">
              Upload or write a CV
            </h2>
            {input}
            <div
              {...soltar.props}
              className={`flex flex-col items-center gap-2 rounded-control border border-dashed bg-paper px-4 py-6 text-center ${
                soltar.encima ? "border-accent bg-accent-tint" : "border-control-border bg-paper"
              }`}
            >
              <svg aria-hidden width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="text-muted">
                <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
                <path d="M14 3v5h5M12 17v-6M9.5 13.5 12 11l2.5 2.5" />
              </svg>
              <p className="text-sm font-semibold">Drag PDFs here</p>
              <button onClick={abrir} className={btn2}>
                Choose files
              </button>
            </div>
            <PegarTexto onEnviar={add.enviarTexto} filas={4} etiqueta="Or type or paste what you know about the candidate" />
            <button onClick={() => setDemo((x) => !x)} aria-expanded={demo} className={`${enlace} self-start text-muted`}>
              {demo ? "Hide the example CV" : "Use an example CV from the network"}
            </button>
            {demo && (
              <div className="border-t border-rule pt-4">
                <EjemploRed onAnadir={add.enviarEjemplo} />
              </div>
            )}
          </section>
          <Recibidos posicion={posicion} add={add} />
        </div>

        <section aria-labelledby="bandeja" className={`${tarjeta} flex min-w-0 flex-col gap-4 p-4 sm:p-5`}>
          <div className="flex flex-col gap-1">
            <h2 id="bandeja" className="text-lg font-semibold">
              Applicants waiting on your platforms
            </h2>
            <p className="text-sm text-muted">Bring them in from your ATS or job boards, all at once.</p>
          </div>
          <FromAts posicion={posicion} onTraer={add.traerAts} columna />
        </section>
      </div>

      <p className="text-[13px] text-muted">{AVISO_CONSENTIMIENTO}</p>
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
        <span aria-live="polite" className="text-[13px] text-muted">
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

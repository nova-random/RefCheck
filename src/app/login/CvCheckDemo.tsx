"use client";
// The sign-in page's demo: a sample CV checked line by line, the way the product does it. Four lines are
// settled by a record, the network or the web; the last one only a person can settle, so a witness answers
// it. It loops, pauses on request, while the tab is hidden and while someone types in the sign-in form,
// and holds on the finished report for anyone who prefers reduced motion (DESIGN.md §11, sign-in page).
// Everything in it is fictional and labelled as a sample.
import { useEffect, useState } from "react";
import { btn2, Estado, type Tono } from "@/components/ui";

type Final = "ok" | "riesgo" | "revisar";
interface Linea {
  puesto: string;
  donde: string;
  fechas: string;
  comprobando: string;
  final: Final;
  nota: string;
  fuente: string;
}

const LINEAS: Linea[] = [
  { puesto: "HR business partner", donde: "Cimenta Global", fechas: "01.2020–06.2026", comprobando: "Reading the employer record", final: "ok", nota: "Matches the employer's record.", fuente: "employer record · Cimenta Global" },
  { puesto: "HR manager", donde: "Lumio", fechas: "02.2017–12.2019", comprobando: "Looking for former colleagues", final: "ok", nota: "Two former colleagues in the network confirm it.", fuente: "network · 2 former colleagues" },
  { puesto: "Marketing & people director", donde: "Motoria", fechas: "01.2026–05.2026", comprobando: "Asking the employer", final: "riesgo", nota: "Employer: she never held a director role.", fuente: "employer · Motoria" },
  { puesto: "Postgraduate, Digital Transformation", donde: "Escuela Abierta", fechas: "09.2022–06.2023", comprobando: "Searching the web", final: "ok", nota: "Listed among the school's graduates.", fuente: "web · school's graduate list" },
  { puesto: "Recruitment specialist", donde: "Grupo Tornal", fechas: "09.2010–07.2014", comprobando: "No record settles it. Asking a witness", final: "revisar", nota: "Started in 09.2011, not 09.2010.", fuente: "witness · Lucía M., voice call" },
];
const FINAL: Record<Final, { tono: Tono; texto: string }> = {
  ok: { tono: "ok", texto: "Confirmed" },
  riesgo: { tono: "riesgo", texto: "Refuted" },
  revisar: { tono: "revisar", texto: "Corrected" },
};

// One run, step by step: how long each step lasts (ms). Lines 1 to 4 take two steps each (checking,
// settled); line 5 takes three (checking, the witness answers, settled), then the report holds and resets.
const DURACION = [700, 800, 450, 800, 450, 800, 450, 800, 450, 1000, 2200, 3500, 450];
const TESTIGO = 10; // the witness card appears
const FIN = 11; // every line settled: the step reduced motion shows
const REINICIO = 12; // fading out before the next run

type Fase = "pendiente" | "comprobando" | "hecha";
function faseDe(i: number, paso: number): Fase {
  const inicio = i < 4 ? 1 + 2 * i : 9;
  const hecha = i < 4 ? 2 + 2 * i : FIN;
  return paso >= hecha ? "hecha" : paso >= inicio ? "comprobando" : "pendiente";
}

const mov = "transition-[opacity,transform] duration-300 ease-out motion-reduce:transition-none";

export function CvCheckDemo({ enPausa }: { enPausa: boolean }) {
  const [paso, setPaso] = useState(0);
  const [pausaManual, setPausaManual] = useState(false);
  const [oculta, setOculta] = useState(false);
  const [quieto, setQuieto] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const alCambiar = () => setQuieto(mq.matches);
    alCambiar();
    mq.addEventListener("change", alCambiar);
    const alVer = () => setOculta(document.hidden);
    document.addEventListener("visibilitychange", alVer);
    return () => {
      mq.removeEventListener("change", alCambiar);
      document.removeEventListener("visibilitychange", alVer);
    };
  }, []);

  const parada = quieto || pausaManual || oculta || enPausa;
  useEffect(() => {
    if (parada) return;
    const t = setTimeout(() => setPaso((p) => (p + 1) % DURACION.length), DURACION[paso]);
    return () => clearTimeout(t);
  }, [paso, parada]);

  const ahora = quieto ? FIN : paso;
  const fases = LINEAS.map((_, i) => faseDe(i, ahora));
  const resueltas = fases.filter((f) => f === "hecha").length;
  const enCurso = fases.findIndex((f) => f === "comprobando");
  const testigo = ahora >= TESTIGO && ahora < REINICIO;

  return (
    <figure className="mx-auto w-full max-w-[660px]">
      <figcaption className="sr-only">
        A sample CV checked line by line. Two lines are confirmed by the employer record and by former colleagues, one is refuted by the employer, one is confirmed on the web, and
        the last one is corrected by a witness on a voice call: she started in 2011, not 2010.
      </figcaption>

      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-[13px] text-muted">Sample check · fictional candidate</p>
        {!quieto && (
          <button type="button" onClick={() => setPausaManual((v) => !v)} aria-pressed={pausaManual} className={`${btn2} min-h-11 px-3 text-[13px]`}>
            {pausaManual ? "Play" : "Pause"}
          </button>
        )}
      </div>

      <div className="relative" aria-hidden>
        <div className={`rounded-panel border border-rule bg-surface px-5 pb-4 pt-5 sm:px-7 sm:pt-6 ${mov} ${ahora === REINICIO ? "opacity-0" : "opacity-100"}`}>
          <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1 border-b-2 border-ink pb-3">
            <div>
              <p className="text-[22px] font-bold leading-tight tracking-[-0.02em]">Beatriz V.</p>
              <p className="mt-0.5 text-[13px] text-muted">Recruiter and HR consultant · Madrid</p>
            </div>
            <p className="text-[13px] text-muted">
              {resueltas === LINEAS.length ? (
                <>
                  <span className="font-mono tabular-nums text-ink">5</span> of <span className="font-mono tabular-nums text-ink">5</span> lines settled
                </>
              ) : enCurso >= 0 ? (
                <>
                  Checking line <span className="font-mono tabular-nums text-ink">{enCurso + 1}</span> of <span className="font-mono tabular-nums text-ink">5</span>
                </>
              ) : (
                "Reading the CV"
              )}
            </p>
          </div>

          <ol className="divide-y divide-rule">
            {LINEAS.map((l, i) => {
              const f = fases[i];
              const fin = FINAL[l.final];
              return (
                <li key={l.puesto} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 py-2.5 sm:grid-cols-[124px_minmax(0,1fr)_auto]">
                  <p className="font-mono text-[12px] tabular-nums text-muted sm:pt-[3px]">{l.fechas}</p>
                  <div className="order-3 col-span-2 min-w-0 sm:order-none sm:col-span-1">
                    <p className="relative inline text-[15px] font-semibold leading-snug">
                      {l.puesto}
                      {l.final === "riesgo" && (
                        <span className={`absolute inset-x-0 top-1/2 h-[2px] origin-left bg-risk ${mov} ${f === "hecha" ? "scale-x-100" : "scale-x-0"}`} />
                      )}
                    </p>
                    <p className="text-[13px] text-muted">{l.donde}</p>
                    <p className={`text-[13px] leading-snug ${mov} ${f === "hecha" ? "opacity-100" : "-translate-y-0.5 opacity-0"}`}>
                      {l.nota} <span className="font-mono text-[11px] font-medium text-accent">[{i + 1}]</span>
                    </p>
                  </div>
                  <div className="order-2 text-right sm:order-none sm:pt-[2px]">
                    {f === "hecha" ? (
                      <Estado tono={fin.tono}>{fin.texto}</Estado>
                    ) : f === "comprobando" ? (
                      <Estado tono="pendiente">{i === 4 ? "Asking a witness" : "Checking"}</Estado>
                    ) : (
                      <Estado tono="ninguno">Not checked yet</Estado>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>

          <ol className="mt-1 border-t border-rule pt-2.5 font-mono text-[12px] leading-[1.6] text-muted">
            {LINEAS.map((l, i) => (
              <li key={l.fuente} className={`${mov} ${fases[i] === "hecha" ? "opacity-100" : "opacity-0"}`}>
                <span className="font-medium text-accent">[{i + 1}]</span> {l.fuente}
              </li>
            ))}
          </ol>
        </div>

        {/* The witness answers the one line no record could settle. */}
        <div
          className={`absolute inset-x-3 bottom-3 rounded-panel border border-rule bg-surface px-4 py-3.5 shadow-[0_1px_2px_rgba(17,19,22,0.08)] min-[1240px]:inset-x-auto min-[1240px]:-right-[256px] min-[1240px]:bottom-[118px] min-[1240px]:w-[240px] ${mov} ${
            testigo ? "translate-y-0 opacity-100 min-[1240px]:translate-x-0" : "pointer-events-none translate-y-2 opacity-0 min-[1240px]:translate-x-3 min-[1240px]:translate-y-0"
          }`}
        >
          <p className="text-[12px] text-muted">
            Witness · voice call · <span className="font-mono tabular-nums">0:42</span>
          </p>
          <p className="mt-1.5 text-[15px] font-semibold leading-snug">Lucía M.</p>
          <p className="text-[13px] text-muted">
            Worked with her at Grupo Tornal, <span className="font-mono tabular-nums">2011–2014</span>
          </p>
          <p className="mt-2 text-[15px] leading-snug">“She joined in 2011, not 2010.”</p>
        </div>
      </div>
    </figure>
  );
}

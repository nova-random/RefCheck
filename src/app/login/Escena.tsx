"use client";
// The sign-in page's flow scene. The job posting sits in the middle with its applications queued under it.
// One CV at a time leaves the queue, flies out to the right, opens as a page and is scanned line by line:
// each line is read, the way it is settled appears (code against a record, the web, the Nova network),
// then its status. A line nothing settles goes to someone who worked with the candidate: you are put in
// touch, and they answer by phone or by chat. The verdict goes back to the queue and the next CV goes out.
// It stops while the tab is hidden and while someone types in the sign-in form, and shows one finished CV
// for reduced motion. All of it is fictional and labelled as a sample (DESIGN.md §7, §11).
import { useEffect, useLayoutEffect, useRef, useState, type ComponentType } from "react";
import { Estado, type Tono } from "@/components/ui";
import { IconoAnuncio, IconoChat, IconoCodigo, IconoLlamada, IconoLupa, IconoPdf, IconoRed, IconoWeb } from "./iconos";

type Via = "codigo" | "web" | "red";
type Icono = ComponentType<{ className?: string }>;
const VIA: Record<Via, { icono: Icono; texto: string }> = {
  codigo: { icono: IconoCodigo, texto: "Employer record, by code" },
  web: { icono: IconoWeb, texto: "Web search, by an agent" },
  red: { icono: IconoRed, texto: "Nova network, by an agent" },
};
const CANAL: Record<"llamada" | "chat", Icono> = {
  llamada: IconoLlamada,
  chat: IconoChat,
};
const RESULTADO: Record<Tono, string> = {
  ok: "Confirmed",
  riesgo: "Refuted",
  revisar: "Corrected",
  ninguno: "Not checked",
  pendiente: "Needs a witness",
};

interface Candidato {
  nombre: string;
  puesto: string;
  archivo: string;
  lineas: { fechas: string; texto: string; via: Via; tono: Tono }[];
  /** The line no record settles, and the person who settles it. */
  testigo?: {
    linea: number;
    nombre: string;
    relacion: string;
    años: string;
    canal: "llamada" | "chat";
    pregunta: string;
    respuesta: string;
    tono: Tono;
  };
  veredicto: { tono: Tono; texto: string };
}
const CANDIDATOS: Candidato[] = [
  {
    nombre: "Marta L.",
    puesto: "Senior backend engineer",
    archivo: "marta_l_cv.pdf",
    lineas: [
      {
        fechas: "2021–2026",
        texto: "Senior backend engineer, Cimenta Global",
        via: "codigo",
        tono: "ok",
      },
      {
        fechas: "2026",
        texto: "Tech lead, Motoria",
        via: "codigo",
        tono: "riesgo",
      },
      {
        fechas: "2019–2026",
        texto: "Maintainer of an open-source queue library",
        via: "web",
        tono: "ok",
      },
      {
        fechas: "2014–2018",
        texto: "Software engineer, Grupo Tornal",
        via: "codigo",
        tono: "pendiente",
      },
    ],
    testigo: {
      linea: 3,
      nombre: "Lucía M.",
      relacion: "Worked with Marta at Grupo Tornal",
      años: "2015–2018",
      canal: "llamada",
      pregunta: "When did Marta join Grupo Tornal?",
      respuesta: "She joined in 2015, a few months after me. Not 2014.",
      tono: "revisar",
    },
    veredicto: { tono: "revisar", texto: "Needs review" },
  },
  {
    nombre: "Daniel R.",
    puesto: "Backend engineer",
    archivo: "daniel_r.pdf",
    lineas: [
      {
        fechas: "2021–2026",
        texto: "Backend engineer, Brava Retail",
        via: "codigo",
        tono: "ok",
      },
      {
        fechas: "2017–2021",
        texto: "Software engineer, Lumio",
        via: "red",
        tono: "ok",
      },
      {
        fechas: "2012–2016",
        texto: "Computer science degree, Universidad del Sur",
        via: "web",
        tono: "ok",
      },
      {
        fechas: "2023",
        texto: "Cloud architecture certificate",
        via: "web",
        tono: "ninguno",
      },
    ],
    veredicto: { tono: "ok", texto: "Clear" },
  },
  {
    nombre: "Irene S.",
    puesto: "Engineering manager",
    archivo: "irene_s_cv.pdf",
    lineas: [
      {
        fechas: "2022–2026",
        texto: "Engineering manager, Norte Logística",
        via: "codigo",
        tono: "pendiente",
      },
      {
        fechas: "2018–2022",
        texto: "Senior developer, Paseo Foods",
        via: "red",
        tono: "ok",
      },
      {
        fechas: "2016–2017",
        texto: "MSc in machine learning, Escuela Abierta",
        via: "web",
        tono: "riesgo",
      },
      {
        fechas: "2013–2018",
        texto: "Java developer, Cimenta Global",
        via: "codigo",
        tono: "ok",
      },
    ],
    testigo: {
      linea: 0,
      nombre: "Pablo G.",
      relacion: "Worked with Irene at Norte Logística",
      años: "2022–2025",
      canal: "chat",
      pregunta: "Did Irene manage the platform team at Norte Logística?",
      respuesta: "No, she was a senior engineer on my team. She never managed people there.",
      tono: "riesgo",
    },
    veredicto: { tono: "riesgo", texto: "High risk" },
  },
];

// One CV, in 170 ms steps: it leaves the queue (0), flies right (1-3), opens (4), each line is read,
// checked and settled (three steps each, from 5). With a witness: you are put in touch (17), the call or
// message goes out (18), the answer arrives (21) and settles the line (23). Then the verdict shows, holds
// and the page closes.
const TICK = 170;
const ABRE = 4;
const CONECTA = 17;
const CONTACTA = 18;
const RESPONDE = 21;
const RESUELVE = 23;
function tiempos(c: Candidato) {
  const veredicto = c.testigo ? 24 : 17;
  // The verdict stays long enough to be read before the page closes.
  return { veredicto, cierra: veredicto + 10, pasos: veredicto + 12 };
}
type Fase = "espera" | "leyendo" | "comprobando" | "hecha";
function faseDe(i: number, t: number): Fase {
  const inicio = 5 + 3 * i;
  if (t >= inicio + 2) return "hecha";
  if (t === inicio + 1) return "comprobando";
  if (t === inicio) return "leyendo";
  return "espera";
}

const mov = "transition-[opacity,transform,background-color] duration-200 ease-out motion-reduce:transition-none";
type Ruta = { x0: number; y0: number; x1: number; y1: number };

export function Escena({ parado, quieto, oculta }: { parado: boolean; quieto: boolean; oculta: boolean }) {
  const [paso, setPaso] = useState(0);
  const [turno, setTurno] = useState(0);
  const [ruta, setRuta] = useState<Ruta | null>(null);
  const escena = useRef<HTMLDivElement>(null);
  const filas = useRef<(HTMLSpanElement | null)[]>([]);
  const destino = useRef<HTMLDivElement>(null);

  const quieta = quieto || oculta || parado;
  useEffect(() => {
    if (quieta) return;
    const id = setTimeout(() => {
      if (paso + 1 < tiempos(CANDIDATOS[turno % CANDIDATOS.length]).pasos) setPaso(paso + 1);
      else {
        setPaso(0);
        setTurno((k) => k + 1);
      }
    }, TICK);
    return () => clearTimeout(id);
  }, [paso, turno, quieta]);

  const n = quieto ? 0 : turno % CANDIDATOS.length;
  const c = CANDIDATOS[n];
  const { veredicto: VEREDICTO, cierra: CIERRA } = tiempos(c);
  const t = quieto ? VEREDICTO + 1 : paso;
  const w = c.testigo;

  // Where the flying file starts (the queued file's icon) and lands (the open page's top left), measured
  // in the scene's own coordinates, again whenever the layout changes size.
  useLayoutEffect(() => {
    const medir = () => {
      const caja = escena.current?.getBoundingClientRect();
      const a = filas.current[n]?.getBoundingClientRect();
      const b = destino.current?.getBoundingClientRect();
      if (caja && a && b)
        setRuta({
          x0: a.left - caja.left,
          y0: a.top - caja.top,
          x1: b.left - caja.left + 16,
          y1: b.top - caja.top + 16,
        });
    };
    medir();
    const ro = new ResizeObserver(medir);
    if (escena.current) ro.observe(escena.current);
    return () => ro.disconnect();
  }, [n]);

  const fases = c.lineas.map((_, i) => faseDe(i, t));
  const actual = fases.findIndex((f) => f === "leyendo" || f === "comprobando");
  const abierta = quieto || (t >= ABRE && t < CIERRA);
  const volando = t >= 1 && t < ABRE;

  const conTestigo = !!w && t >= CONECTA;
  const resuelta = !!w && t >= RESUELVE;

  let estado = "Reading the CV";
  if (t < ABRE) estado = `Opening ${c.archivo}`;
  else if (actual >= 0) estado = fases[actual] === "leyendo" ? `Reading line ${actual + 1} of ${c.lineas.length}` : `Checking line ${actual + 1}`;
  else if (t >= VEREDICTO) estado = "Checked";
  else if (w && t >= RESPONDE) estado = "Answer received";
  else if (w && t >= CONTACTA) estado = w.canal === "llamada" ? `Calling ${w.nombre}` : `Waiting for ${w.nombre}`;
  else if (w && t >= CONECTA) estado = `Line ${w.linea + 1} needs a witness`;

  return (
    <div ref={escena} aria-hidden className="relative grid gap-5 rounded-[28px] bg-paper p-5 shadow-[inset_0_2px_6px_rgb(0_0_0/0.07),inset_0_0_0_1px_rgb(0_0_0/0.04)] sm:p-7 md:grid-cols-[minmax(220px,260px)_minmax(0,1fr)] md:items-center md:gap-7">
      {/* The job posting, with its applications queued under it. */}
      <div className="rounded-panel bg-surface shadow-[0_1px_2px_rgb(0_0_0/0.05),0_12px_32px_-16px_rgb(0_0_0/0.22)] p-5">
        <div className="flex items-center gap-2">
          <IconoAnuncio />
          <p className="text-[12px] text-muted">Job posting</p>
        </div>
        <p className="mt-2 text-[19px] font-semibold leading-tight tracking-[-0.015em]">Senior backend engineer</p>
        <p className="text-[13px] text-muted">Madrid · hybrid · Go and PostgreSQL</p>
        <p className="mt-4 border-t border-rule pt-3 text-[12px] text-muted">Applications</p>
        <ul className="mt-1">
          {CANDIDATOS.map((k, i) => {
            const fuera = !quieto && i === n && t < CIERRA; // out being checked
            const hecho = quieto ? i === 0 : i < n || (i === n && t >= CIERRA);
            return (
              <li key={k.archivo} className="flex items-center gap-2.5 py-1.5">
                <span
                  ref={(el) => {
                    filas.current[i] = el;
                  }}
                  className={`${mov} ${fuera ? "opacity-20" : "opacity-100"}`}
                >
                  <IconoPdf className="h-5 w-5" />
                </span>
                <span className={`min-w-0 flex-1 truncate font-mono text-[12px] ${hecho ? "text-muted" : "text-ink"}`}>{k.archivo}</span>
                {hecho && <Estado tono={k.veredicto.tono}>{k.veredicto.texto}</Estado>}
              </li>
            );
          })}
        </ul>
      </div>

      {/* Where each CV is opened and scanned. */}
      <div className="min-w-0 space-y-3">
        <div ref={destino} className="relative">
          <div className="absolute inset-0 flex items-center justify-center rounded-panel border border-dashed border-control-border/80">
            <p className="text-[13px] text-muted">Next CV</p>
          </div>
          <div
            className={`relative origin-left rounded-panel bg-surface shadow-[0_1px_2px_rgb(0_0_0/0.05),0_12px_32px_-16px_rgb(0_0_0/0.22)] p-5 transition-[opacity,transform] duration-200 ease-out motion-reduce:transition-none ${
              abierta ? "scale-100 opacity-100" : "scale-[0.92] opacity-0"
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <p className="flex min-w-0 items-center gap-1.5 font-mono text-[11px] text-muted">
                <IconoPdf className="h-4 w-4 text-ink" />
                <span className="truncate">{c.archivo}</span>
              </p>
              <p className="flex shrink-0 items-center gap-1.5 text-[12px] text-muted">
                <IconoLupa className="h-4 w-4 text-ink" />
                {estado}
              </p>
            </div>
            <div className="mt-3 flex items-end justify-between gap-3 border-b border-rule pb-2">
              <div className="min-w-0">
                <p className="text-[18px] font-semibold leading-tight tracking-[-0.01em]">{c.nombre}</p>
                <p className="truncate text-[12px] text-muted">{c.puesto}</p>
              </div>
              <span className={`${mov} ${t >= VEREDICTO ? "opacity-100" : "opacity-0"}`}>
                <Estado tono={c.veredicto.tono}>{c.veredicto.texto}</Estado>
              </span>
            </div>
            <ol className="divide-y divide-rule">
              {c.lineas.map((l, i) => {
                const f = fases[i];
                const delTestigo = w?.linea === i;
                const Icono = delTestigo && resuelta ? CANAL[w.canal] : VIA[l.via].icono;
                const visto = f === "comprobando" || f === "hecha";
                const metodo = delTestigo && resuelta ? `${w.canal === "llamada" ? "Voice call with" : "Chat with"} ${w.nombre}` : VIA[l.via].texto;
                const tono = delTestigo && resuelta ? w.tono : l.tono;
                const marcada = f === "leyendo" || (delTestigo && conTestigo && !resuelta);
                return (
                  <li
                    key={`${n}-${i}`}
                    className={`grid grid-cols-[22px_minmax(0,1fr)_auto] items-center gap-x-3 rounded-control px-1.5 py-2.5 ${mov} ${marcada ? "bg-accent-tint" : "bg-transparent"}`}
                  >
                    <span className={`${mov} ${visto ? "opacity-100" : "opacity-0"}`}>
                      <Icono className="h-5 w-5" />
                    </span>
                    <span className="min-w-0">
                      <span className={`block truncate text-[14px] leading-snug ${f === "espera" ? "text-muted" : "text-ink"}`}>{l.texto}</span>
                      <span className="block truncate text-[11px] leading-snug text-muted">
                        <span className="font-mono">{l.fechas}</span>
                        <span className={`${mov} ${visto ? "opacity-100" : "opacity-0"}`}> · {metodo}</span>
                      </span>
                    </span>
                    <span className="text-right">
                      {f === "hecha" ? (
                        <Estado tono={tono}>{RESULTADO[tono]}</Estado>
                      ) : f === "espera" ? null : (
                        <Estado tono="pendiente">{f === "leyendo" ? "Reading" : "Checking"}</Estado>
                      )}
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>

        {/* A line nothing settles: you are put in touch with someone who worked with the candidate. */}
        <div className="relative min-h-[188px]">
          <div className="absolute inset-0 flex items-center justify-center rounded-panel border border-dashed border-control-border/80 px-6">
            <p className="text-center text-[13px] leading-relaxed text-muted">When no record settles a line, you are put in touch with someone who worked with the candidate.</p>
          </div>
          {w && (
            <div
              className={`relative rounded-panel bg-surface shadow-[0_1px_2px_rgb(0_0_0/0.05),0_12px_32px_-16px_rgb(0_0_0/0.22)] p-4 transition-[opacity,transform] duration-200 ease-out motion-reduce:transition-none ${
                conTestigo && t < CIERRA ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0"
              }`}
            >
              <p className="flex items-center gap-2 text-[12px] text-muted">
                {(() => {
                  const C = CANAL[w.canal];
                  return <C className="h-5 w-5 text-ink" />;
                })()}
                Connecting you with someone who can confirm line {w.linea + 1}
              </p>
              <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-3">
                <p className="text-[15px] font-semibold">{w.nombre}</p>
                <p className="text-[12px] text-muted">
                  {w.relacion}, <span className="font-mono">{w.años}</span>
                </p>
              </div>
              {w.canal === "llamada" ? (
                <div className="mt-3 min-h-[64px]">
                  {t >= RESPONDE ? (
                    <>
                      <p className="text-[12px] text-muted">
                        Voice call · <span className="font-mono">0:38</span>
                      </p>
                      <p className="mt-1 text-[15px] leading-snug">“{w.respuesta}”</p>
                    </>
                  ) : (
                    <span className={`${mov} ${t >= CONTACTA ? "opacity-100" : "opacity-0"}`}>
                      <Estado tono="pendiente">Calling {w.nombre}</Estado>
                    </span>
                  )}
                </div>
              ) : (
                <div className="mt-3 flex min-h-[64px] flex-col gap-1.5">
                  <p className={`max-w-[85%] self-end rounded-panel bg-none-tint px-3 py-1.5 text-[13px] leading-snug ${mov} ${t >= CONTACTA ? "opacity-100" : "opacity-0"}`}>
                    {w.pregunta}
                  </p>
                  <p
                    className={`max-w-[85%] self-start rounded-panel border border-rule px-3 py-1.5 text-[13px] leading-snug ${mov} ${t >= RESPONDE ? "opacity-100" : "opacity-0"}`}
                  >
                    {w.respuesta}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* The CV on its way from the queue to the page. */}
      {ruta && !quieto && (
        <span
          className="pointer-events-none absolute left-0 top-0 flex h-12 w-10 items-center justify-center rounded-control bg-surface shadow-[0_6px_18px_-6px_rgb(0_0_0/0.35)]"
          style={{
            transform: volando ? `translate(${ruta.x1}px, ${ruta.y1}px)` : `translate(${ruta.x0 - 10}px, ${ruta.y0 - 14}px) rotate(-6deg)`,
            opacity: t < ABRE ? 1 : 0,
            transition: t === 0 ? "none" : "transform 480ms cubic-bezier(0.3, 0, 0.2, 1), opacity 180ms ease-out",
          }}
        >
          <IconoPdf className="h-6 w-6" />
        </span>
      )}
    </div>
  );
}

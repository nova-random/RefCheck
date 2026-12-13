// The flow scene of the app's sign-in page (src/app/login/Escena.tsx), redrawn for the 1920×1080 stage: same data,
// same steps and timing, plain CSS instead of Tailwind, and the three parts side by side instead of stacked.
// One CV at a time leaves the queue, opens, is read line by line, and a line no record settles goes to someone who
// worked with the candidate. All of it is sample data. It runs only while its beat is on screen; in capture mode
// and with reduced motion it shows one finished CV.
import { useEffect, useLayoutEffect, useRef, useState, type ComponentType } from 'react';
import { flags, reducedMotion } from 'beatdeck';

type Tono = 'ok' | 'riesgo' | 'revisar' | 'ninguno' | 'pendiente';
const Estado = ({ tono, children }: { tono: Tono; children: React.ReactNode }) => (
  <span className={`est est-${tono}`}><i />{children}</span>
);

function Icono({ children, size = 30 }: { children: React.ReactNode; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="square" strokeLinejoin="miter" aria-hidden width={size} height={size} style={{ flex: "none" }}>
      {children}
    </svg>
  );
}

type P = { size?: number };

/** A job posting going out. */
const IconoAnuncio = (p: P) => (
  <Icono {...p}>
    <path d="M3 10v4h3l7 4V6l-7 4H3z" />
    <path d="M16.5 9.5c.9 1.2.9 3.8 0 5" />
    <path d="M19 7.5c2 2.4 2 6.6 0 9" />
  </Icono>
);

/** A CV as a file. */
const IconoPdf = (p: P) => (
  <Icono {...p}>
    <path d="M6 3h8l4 4v14H6z" />
    <path d="M14 3v4h4" />
    <path d="M9 12h6M9 15h6M9 18h3" />
  </Icono>
);

/** Reading the CV, line by line. */
const IconoLupa = (p: P) => (
  <Icono {...p}>
    <circle cx="10.5" cy="10.5" r="6.5" />
    <path d="M15.5 15.5 21 21" />
  </Icono>
);

/** Settled by code against a record. */
const IconoCodigo = (p: P) => (
  <Icono {...p}>
    <path d="m8 7-5 5 5 5M16 7l5 5-5 5" />
  </Icono>
);

/** Settled by an agent on the web. */
const IconoWeb = (p: P) => (
  <Icono {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18" />
  </Icono>
);

/** Settled by former colleagues in the Nova network. */
const IconoRed = (p: P) => (
  <Icono {...p}>
    <circle cx="8" cy="9" r="3" />
    <circle cx="16.5" cy="10" r="2.5" />
    <path d="M3 20c0-3 2.2-5 5-5s5 2 5 5M14.5 15.3c2.8 0 5 1.6 5 4.7" />
  </Icono>
);

/** Settled by a witness on a voice call. */
const IconoLlamada = (p: P) => (
  <Icono {...p}>
    <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4c0 .6-.4 1-1 1A16 16 0 0 1 4 5c0-.6.4-1 1-1z" />
  </Icono>
);

/** Settled by a witness over chat. */
const IconoChat = (p: P) => (
  <Icono {...p}>
    <path d="M4 5h16v11H10l-4 3.5V16H4z" />
    <path d="M8 9.5h8M8 12.5h5" />
  </Icono>
);

type Via = "codigo" | "web" | "red";
type Icono = ComponentType<{ size?: number }>;
const VIA: Record<Via, { icono: Icono; texto: string }> = {
  codigo: { icono: IconoCodigo, texto: "Employer record, by code" },
  web: { icono: IconoWeb, texto: "Web search, by an agent" },
  red: { icono: IconoRed, texto: "Nova network, by an agent" },
};
const CANAL: Record<"llamada" | "chat", Icono> = { llamada: IconoLlamada, chat: IconoChat };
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


type Ruta = { x0: number; y0: number; x1: number; y1: number };
/** Position of `el` inside `caja`, from layout offsets: the stage is scaled to the window, so screen rects lie. */
function dentro(el: HTMLElement, caja: HTMLElement) {
  let x = 0, y = 0;
  for (let e: HTMLElement | null = el; e && e !== caja; e = e.offsetParent as HTMLElement | null) { x += e.offsetLeft; y += e.offsetTop; }
  return { x, y };
}

export function Flow({ run }: { run: boolean }) {
  const quieto = flags.capture || reducedMotion.get();
  const [paso, setPaso] = useState(0);
  const [turno, setTurno] = useState(0);
  const [ruta, setRuta] = useState<Ruta | null>(null);
  const escena = useRef<HTMLDivElement>(null);
  const filas = useRef<(HTMLSpanElement | null)[]>([]);
  const destino = useRef<HTMLDivElement>(null);

  // Restart from the first CV every time the beat is entered.
  useEffect(() => { if (run) { setPaso(0); setTurno(0); } }, [run]);
  useEffect(() => {
    if (quieto || !run) return;
    const id = setTimeout(() => {
      if (paso + 1 < tiempos(CANDIDATOS[turno % CANDIDATOS.length]).pasos) setPaso(paso + 1);
      else { setPaso(0); setTurno((k) => k + 1); }
    }, TICK);
    return () => clearTimeout(id);
  }, [paso, turno, quieto, run]);

  const n = quieto ? 0 : turno % CANDIDATOS.length;
  const c = CANDIDATOS[n];
  const { veredicto: VEREDICTO, cierra: CIERRA } = tiempos(c);
  const t = quieto ? VEREDICTO + 1 : paso;
  const w = c.testigo;

  useLayoutEffect(() => {
    const caja = escena.current, a = filas.current[n], b = destino.current;
    if (!caja || !a || !b) return;
    const p = dentro(a, caja), q = dentro(b, caja);
    setRuta({ x0: p.x, y0: p.y, x1: q.x + 28, y1: q.y + 28 });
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
  const Canal = w ? CANAL[w.canal] : null;

  return (
    <div ref={escena} aria-hidden className="flow">
      <div className="fcard fq">
        <p className="fsmall"><IconoAnuncio size={30} />Job posting</p>
        <p className="ftitle">Senior backend engineer</p>
        <p className="fsub">Madrid · hybrid · Go and PostgreSQL</p>
        <p className="fsmall fapps">Applications</p>
        <ul>
          {CANDIDATOS.map((k, i) => {
            const fuera = !quieto && i === n && t < CIERRA;
            const hecho = quieto ? i === 0 : i < n || (i === n && t >= CIERRA);
            return (
              <li key={k.archivo}>
                <span ref={(el) => { filas.current[i] = el; }} className="fmov" style={{ opacity: fuera ? 0.2 : 1 }}><IconoPdf size={28} /></span>
                <span className={`ffile ${hecho ? "done" : ""}`}>{k.archivo}</span>
                {hecho && <Estado tono={k.veredicto.tono}>{k.veredicto.texto}</Estado>}
              </li>
            );
          })}
        </ul>
      </div>

      <div ref={destino} className="fslot">
        <p className="fempty" data-audit="off">Next CV</p>
        <div className="fcard fcv" style={{ opacity: abierta ? 1 : 0, transform: abierta ? "none" : "scale(.92)" }}>
          <div className="frow">
            <p className="fsmall fmono"><IconoPdf size={24} />{c.archivo}</p>
            <p className="fsmall"><IconoLupa size={24} />{estado}</p>
          </div>
          <div className="frow fwho">
            <div><p className="ftitle">{c.nombre}</p><p className="fsub">{c.puesto}</p></div>
            <span className="fmov" style={{ opacity: t >= VEREDICTO ? 1 : 0 }}><Estado tono={c.veredicto.tono}>{c.veredicto.texto}</Estado></span>
          </div>
          <ol>
            {c.lineas.map((l, i) => {
              const f = fases[i];
              const delTestigo = w?.linea === i;
              const Ico = delTestigo && resuelta ? CANAL[w.canal] : VIA[l.via].icono;
              const visto = f === "comprobando" || f === "hecha";
              const metodo = delTestigo && resuelta ? `${w.canal === "llamada" ? "Voice call with" : "Chat with"} ${w.nombre}` : VIA[l.via].texto;
              const tono = delTestigo && resuelta ? w.tono : l.tono;
              const marcada = f === "leyendo" || (delTestigo && conTestigo && !resuelta);
              return (
                <li key={`${n}-${i}`} className={`fmov ${marcada ? "on" : ""}`}>
                  <span className="fmov" style={{ opacity: visto ? 1 : 0 }}><Ico size={30} /></span>
                  <span className="fline">
                    <span className={f === "espera" ? "wait" : ""}>{l.texto}</span>
                    <small><b>{l.fechas}</b><span className="fmov" style={{ opacity: visto ? 1 : 0 }}> · {metodo}</span></small>
                  </span>
                  <span>
                    {f === "hecha" ? <Estado tono={tono}>{RESULTADO[tono]}</Estado> : f === "espera" ? null : <Estado tono="pendiente">{f === "leyendo" ? "Reading" : "Checking"}</Estado>}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      </div>

      <div className="fslot">
        <p className="fempty" data-audit="off">When no record settles a line, the agent asks someone who worked with the candidate.</p>
        {w && Canal && (
          <div className="fcard fwit" style={{ opacity: conTestigo && t < CIERRA ? 1 : 0, transform: conTestigo && t < CIERRA ? "none" : "translateY(12px)" }}>
            <p className="fsmall"><Canal size={30} />Asking someone who can confirm line {w.linea + 1}</p>
            <p className="ftitle">{w.nombre}</p>
            <p className="fsub">{w.relacion}, <b>{w.años}</b></p>
            {w.canal === "llamada" ? (
              <div className="fans">
                {t >= RESPONDE ? (
                  <><p className="fsmall">Voice call · <b>0:38</b></p><p className="fquote">“{w.respuesta}”</p></>
                ) : (
                  <span className="fmov" style={{ opacity: t >= CONTACTA ? 1 : 0 }}><Estado tono="pendiente">Calling {w.nombre}</Estado></span>
                )}
              </div>
            ) : (
              <div className="fans fchat">
                <p className="fmov q" style={{ opacity: t >= CONTACTA ? 1 : 0 }}>{w.pregunta}</p>
                <p className="fmov a" style={{ opacity: t >= RESPONDE ? 1 : 0 }}>{w.respuesta}</p>
              </div>
            )}
          </div>
        )}
      </div>

      {ruta && !quieto && (
        <span
          className="ffly"
          style={{
            transform: volando ? `translate(${ruta.x1}px, ${ruta.y1}px)` : `translate(${ruta.x0 - 14}px, ${ruta.y0 - 18}px) rotate(-6deg)`,
            opacity: t < ABRE ? 1 : 0,
            transition: t === 0 ? "none" : "transform 480ms cubic-bezier(0.3, 0, 0.2, 1), opacity 180ms ease-out",
          }}
        >
          <IconoPdf size={34} />
        </span>
      )}
    </div>
  );
}

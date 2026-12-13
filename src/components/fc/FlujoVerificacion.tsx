"use client";
// How a candidate's CV was checked, drawn as a flow of cards (like a workflow canvas): the CV read into
// claims, our own records, the verification agent with the referees it asked, and the result. Beads run
// along the connections, one per claim. Our records and the agent open in place: the card grows over the
// canvas and lists, line by line, where each claim was checked and what settled it; each line opens the
// same "how we checked" sheet as the CV. Also the one-line live status shown while the check runs (EnCurso).
import { useEffect, useLayoutEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import { STATUS, type Check, type Perfil, type Source, type Status } from "@/app/candidate-profile/data";
import { IconoCodigo, IconoLlamada, IconoLupa, IconoPdf, IconoRed, IconoWeb } from "@/app/login/iconos";
import { Estado, Marca, num, type Tono } from "@/components/ui";
import type { EstadoAgente, ResultadoLinea } from "@/lib/agente";
import type { ContactoRef } from "@/lib/referentes";

const TONO: Record<Status, Tono> = { verified: "ok", partial: "revisar", false: "riesgo", unverified: "ninguno" };
const COLOR: Record<Status, string> = { verified: "var(--color-ok)", partial: "var(--color-review)", false: "var(--color-risk)", unverified: "var(--color-none)" };

type EstadoPaso = "hecho" | "corriendo" | "esperando" | "omitido" | "fallo";
type Icono = ComponentType<{ className?: string }>;
type Abierta = "registros" | "agente";

export interface DatosFlujo {
  perfil: Perfil;
  agente: EstadoAgente | null | undefined;
  /** The agent can't run here (not set up, or it answered 503). */
  sinAgente: boolean;
  contactos: ContactoRef[];
  /** The agent hasn't finished yet (or hasn't started). */
  pendiente: boolean;
  buscandoEmails: boolean;
  /** The invitations to referees are being written right now. */
  escribiendo?: boolean;
  onSelect: (id: string) => void;
  /** Who this is (job/candidate), so the beads run through the flow only the first time it is opened. */
  clave?: string;
}

/* —— where a claim can be checked, cheapest first —— */

type Fuente = "nova" | "linkedin" | "osint" | "oficial" | "cert";
const ORDEN: Fuente[] = ["nova", "linkedin", "osint", "oficial", "cert"];

const IconoEdificio = ({ className = "h-6 w-6" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="square" aria-hidden className={`shrink-0 ${className}`}>
    <path d="M3 10l9-6 9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18" />
  </svg>
);
const IconoSello = ({ className = "h-6 w-6" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="square" aria-hidden className={`shrink-0 ${className}`}>
    <circle cx="12" cy="9" r="5" />
    <path d="M9 13.5L8 21l4-2 4 2-1-7.5" />
  </svg>
);
const IconoSobre = ({ className = "h-6 w-6" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="square" aria-hidden className={`shrink-0 ${className}`}>
    <rect x="3" y="5" width="18" height="14" />
    <path d="M3 7l9 6 9-6" />
  </svg>
);

const FUENTES: Record<Fuente, { nombre: string; logo?: string; Icono?: Icono }> = {
  nova: { nombre: "Nova Recruiter", logo: "/platforms/nova.png" },
  linkedin: { nombre: "LinkedIn", logo: "/platforms/linkedin.png" },
  osint: { nombre: "OSINT", Icono: IconoLupa },
  oficial: { nombre: "Official records", Icono: IconoEdificio },
  cert: { nombre: "Certification", Icono: IconoSello },
};

/** What kind of line a claim is, to know which sources can settle it. */
function tipoDe(ch: Check): "cert" | "titulo" | "empresa" | "puesto" {
  const t = `${ch.label} ${ch.claimed}`.toLowerCase();
  if (/certif|pmp|scrum|aws|credly|itil|prince2|ielts|toefl|cambridge/.test(t)) return "cert";
  if (/degree|msc|bsc|m[aá]ster|grado|licenci|universi|phd|mba|t[ií]tulo|ingenier[ií]a/.test(t)) return "titulo";
  if (/founder|fundador|co-?owner|administrador|propietari/.test(t)) return "empresa";
  return "puesto";
}
const ESCALERA: Record<ReturnType<typeof tipoDe>, Fuente[]> = {
  cert: ["nova", "linkedin", "cert"],
  titulo: ["nova", "linkedin", "oficial"],
  empresa: ["nova", "osint", "oficial"],
  puesto: ["nova", "linkedin", "osint"],
};

/** The source a piece of evidence came from, or null for what a person said. */
function fuenteDe(s: Source): Fuente | null {
  const t = `${s.kind} ${s.name}`.toLowerCase();
  if (/reference|referee|self-reported|cv only/.test(t)) return null;
  if (/certif|pmi|credly|scrum|cambridge|ielts|toefl/.test(t)) return "cert";
  if (/linkedin/.test(t)) return "linkedin";
  if (/nova|network|colleague/.test(t)) return "nova";
  if (/registry|registro|borme|ministerio|titulados|official/.test(t)) return "oficial";
  return "osint";
}

interface Paso {
  fuente: Fuente | "referentes";
  estado: "fallo" | "acierto" | "espera";
  tono: Tono;
}

/** The sources tried for one line, in order, stopping at the one that settled it; then the referees, if asked. */
function rutaDe(ch: Check, r: ResultadoLinea | undefined, preguntada: boolean, respondida: boolean): Paso[] {
  const escalera = ESCALERA[tipoDe(ch)];
  const status = r?.status ?? ch.status;
  const acierto = status !== "unverified" ? ((r?.sources ?? ch.sources).map(fuenteDe).find(Boolean) ?? null) : null;
  const lista = acierto && !escalera.includes(acierto) ? [...escalera, acierto].sort((a, b) => ORDEN.indexOf(a) - ORDEN.indexOf(b)) : escalera;
  const pasos: Paso[] = [];
  for (const f of lista) {
    if (f === acierto) {
      pasos.push({ fuente: f, estado: "acierto", tono: TONO[status] });
      break;
    }
    pasos.push({ fuente: f, estado: "fallo", tono: "ninguno" });
  }
  if (preguntada) pasos.push({ fuente: "referentes", estado: respondida ? "acierto" : "espera", tono: respondida ? TONO[ch.status] : "revisar" });
  return pasos;
}

/* —— how each referee was reached —— */

interface Canal {
  tipo: "email" | "llamada";
  texto: string;
  tono: Tono;
  vivo?: boolean;
}

function canalesDe(c: ContactoRef): Canal[] {
  if (c.estado === "borrador") return [{ tipo: "email", texto: "Draft, waiting for you", tono: "ninguno" }];
  const envio = c.envio?.estado;
  const email: Canal =
    envio === "esperando_email"
      ? { tipo: "email", texto: "Finding their email", tono: "pendiente", vivo: true }
      : envio === "fallido"
        ? { tipo: "email", texto: "Email failed", tono: "riesgo" }
        : envio === "en_bandeja"
          ? { tipo: "email", texto: "Email in outbox", tono: "revisar" }
          : { tipo: "email", texto: "Email sent", tono: "revisar" };
  const ll = c.llamada;
  const llamada: Canal | null = !ll
    ? null
    : ll.estado === "llamando"
      ? { tipo: "llamada", texto: "Calling…", tono: "pendiente", vivo: true }
      : ll.estado === "terminada"
        ? { tipo: "llamada", texto: ll.segundos ? `Called · ${Math.max(1, Math.round(ll.segundos / 60))} min` : "Called", tono: "ok" }
        : ll.estado === "sin_respuesta"
          ? { tipo: "llamada", texto: "No answer", tono: "revisar" }
          : { tipo: "llamada", texto: "Call failed", tono: "riesgo" };
  return llamada ? [email, llamada] : [email];
}

const iniciales = (nombre: string) =>
  nombre
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");

const TEXTO_TONO: Record<Tono, string> = { ok: "text-ok", revisar: "text-review", riesgo: "text-risk", ninguno: "text-muted", pendiente: "text-accent" };
const FONDO_TONO: Record<Tono, string> = { ok: "bg-ok-tint", revisar: "bg-review-tint", riesgo: "bg-risk-tint", ninguno: "bg-none-tint", pendiente: "bg-accent-tint" };

/* —— the flow —— */

export function FlujoVerificacion({ perfil, agente, sinAgente, contactos, pendiente, buscandoEmails, escribiendo, onSelect, clave }: DatosFlujo) {
  const { checks, checkOrder } = perfil;
  const total = checkOrder.length;
  const alAgente = (agente?.lineas ?? []).filter((id) => checks[id]);
  const setAgente = new Set(alAgente);
  const enviados = contactos.filter((c) => c.estado !== "borrador");
  const preguntadas = [...new Set(enviados.flatMap((c) => c.preguntas.map((p) => p.checkId)))].filter((id) => checks[id]);
  const respondidas = new Set(enviados.filter((c) => c.estado === "respondido").flatMap((c) => c.preguntas.map((p) => p.checkId)));
  const enRegistros = checkOrder.filter((id) => !setAgente.has(id) && !preguntadas.includes(id));
  const criticas = checkOrder.filter((id) => checks[id].critical).length;
  // "Settled" means an answer either way (confirmed or contradicted); doubtful and unverified claims stay open.
  const cerrada = (id: string) => checks[id].status === "verified" || checks[id].status === "false";
  const cerradasRegistros = enRegistros.filter(cerrada);
  const abiertasRegistros = enRegistros.filter((id) => !cerrada(id));
  const resultados = agente?.resultados ?? [];
  const resultadoDe = (id: string) => resultados.find((r) => r.id === id);
  const hechas = alAgente.filter((id) => resultadoDe(id) || agente?.progreso?.lineas[id]?.estado === "hecha").length;
  const lineasAgente = [...alAgente, ...preguntadas.filter((id) => !setAgente.has(id))];
  const rutas = Object.fromEntries(lineasAgente.map((id) => [id, rutaDe(checks[id], resultadoDe(id), preguntadas.includes(id), respondidas.has(id))]));
  const usadas = ORDEN.filter((f) => lineasAgente.some((id) => rutas[id].some((p) => p.fuente === f)));
  const verificadasAgente = alAgente.filter((id) => checks[id].status === "verified").length;
  const abiertasAgente = alAgente.filter((id) => !cerrada(id) && !preguntadas.includes(id)).length;
  const respondidos = enviados.filter((c) => c.estado === "respondido").length;

  // The agent's own state, and the referees', merged into one card.
  const estadoAgente: EstadoPaso = !agente
    ? sinAgente
      ? "omitido"
      : "esperando"
    : agente.estado === "en_cola"
      ? "esperando"
      : agente.estado === "corriendo"
        ? "corriendo"
        : agente.estado === "error"
          ? "fallo"
          : alAgente.length
            ? "hecho"
            : "omitido";
  const refCorriendo = escribiendo || buscandoEmails || (enviados.length > 0 && respondidos < enviados.length);
  const estado: EstadoPaso = estadoAgente === "corriendo" || refCorriendo ? "corriendo" : estadoAgente === "omitido" && enviados.length ? "hecho" : estadoAgente;
  const notaAgente =
    estadoAgente === "omitido" && !agente
      ? "Not set up here"
      : agente?.estado === "en_cola"
        ? "Queued"
        : agente?.estado === "corriendo"
          ? `${agente.simulado ? "Simulated · " : ""}${hechas} of ${alAgente.length} done`
          : agente?.estado === "error"
            ? "Failed"
            : `${verificadasAgente} verified · ${abiertasAgente} open`;
  const notaReferentes = escribiendo
    ? "Writing to them"
    : buscandoEmails
      ? "Finding their emails"
      : enviados.length
        ? `${respondidos} of ${enviados.length} answered`
        : pendiente
          ? "After the agent"
          : perfil.referentes?.aPreguntar
            ? "Not asked yet"
            : "Nobody to ask";

  const abierto = estado === "corriendo" || estado === "esperando" || pendiente;
  const falsas = checkOrder.filter((id) => checks[id].status === "false").length;
  const abiertas = checkOrder.filter((id) => !cerrada(id)).length;
  const tonoResultado: Tono = falsas ? "riesgo" : abiertas ? "revisar" : "ok";
  const n = (s: Status) => checkOrder.filter((id) => checks[id].status === s).length;

  // The card grown over the canvas.
  const [abierta, setAbierta] = useState<Abierta | null>(null);
  const [cerrando, setCerrando] = useState(false);
  const lienzo = useRef<HTMLDivElement>(null);
  const grande = useRef<HTMLDivElement>(null);
  const tarjetas = useRef<Partial<Record<Abierta, HTMLElement | null>>>({});

  const desde = (g: HTMLElement, c: HTMLElement) => {
    const gr = g.getBoundingClientRect();
    const cr = c.getBoundingClientRect();
    return `translate(${cr.left - gr.left}px, ${cr.top - gr.top}px) scale(${cr.width / gr.width}, ${cr.height / gr.height})`;
  };
  // Grows from where the card sits: start drawn over the card, then let it go to its full size.
  useLayoutEffect(() => {
    const g = grande.current;
    const c = abierta && tarjetas.current[abierta];
    const l = lienzo.current;
    if (!g || !c || !l || cerrando) return;
    l.style.minHeight = `${g.offsetHeight}px`;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    g.style.transition = "none";
    g.style.transform = desde(g, c);
    g.getBoundingClientRect();
    g.style.transition = "transform 420ms cubic-bezier(.2,.8,.2,1)";
    g.style.transform = "none";
  }, [abierta, cerrando]);

  const cerrar = () => {
    const g = grande.current;
    const c = abierta && tarjetas.current[abierta];
    if (!g || !c || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setAbierta(null);
      if (lienzo.current) lienzo.current.style.minHeight = "";
      return;
    }
    setCerrando(true);
    g.style.transform = desde(g, c);
    setTimeout(() => {
      setAbierta(null);
      setCerrando(false);
      if (lienzo.current) lienzo.current.style.minHeight = "";
    }, 420);
  };
  useEffect(() => {
    if (!abierta) return;
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && cerrar();
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  });

  // The beads run through the whole flow once: the first time this profile's flow is opened in this browser.
  const primera = usePrimeraVez(clave ? `fc-flujo-visto:${clave}` : null);

  // What flows along each connection, one bead per claim. Into a step still at work they keep coming.
  const azul = (k: number) => Array(k).fill("var(--color-accent)");
  const aristas = [
    { n: total, texto: `${total} claims read from the CV`, colores: azul(total), retraso: 0.2, bucle: false },
    { n: alAgente.length, texto: `${alAgente.length} claims our records couldn't settle, sent to the agent`, colores: azul(alAgente.length), retraso: 1.6, bucle: estadoAgente === "corriendo" },
    { n: total, texto: `${total} claims in the result`, colores: checkOrder.map((id) => COLOR[checks[id].status]), retraso: 2.4, bucle: false },
  ];

  return (
    <div
      className="overflow-x-auto rounded-panel border border-rule bg-paper p-5"
      style={{ backgroundImage: "radial-gradient(var(--color-rule) 1px, transparent 1px)", backgroundSize: "16px 16px" }}
    >
      <div ref={lienzo} className="relative min-w-[860px] transition-[min-height] duration-300">
        <ol className={`grid grid-cols-[1fr_56px_1fr_56px_1.55fr_56px_1fr] items-stretch transition-opacity duration-300 ${abierta ? "opacity-25" : ""}`}>
          <li className="flex">
            <Tarjeta titulo="CV read" iconos={[IconoPdf]} estado="hecho">
              <Cifra n={total} unidad={total === 1 ? "claim" : "claims"} />
              <Pie>{criticas ? `${criticas} critical` : "Claims extracted"}</Pie>
            </Tarjeta>
          </li>
          <Arista {...aristas[0]} primera={primera} />
          <li className="flex">
            <Tarjeta titulo="Our records" iconos={[IconoCodigo]} estado="hecho" onAbrir={() => setAbierta("registros")} refTarjeta={(el) => (tarjetas.current.registros = el)}>
              <Cifra n={cerradasRegistros.length} unidad="settled" />
              <Pie>
                {alAgente.length} to the agent
                <br />
                {abiertasRegistros.length} left open
                <span className="mt-2 block font-medium text-accent">Open ⤢</span>
              </Pie>
            </Tarjeta>
          </li>
          <Arista {...aristas[1]} primera={primera} />
          <li className="flex">
            <Tarjeta titulo="Verification agent" iconos={[IconoWeb, IconoRed]} estado={estado} onAbrir={() => setAbierta("agente")} refTarjeta={(el) => (tarjetas.current.agente = el)}>
              <Cifra n={alAgente.length} unidad="checked" apagada={estadoAgente === "omitido"} />
              <div className="mt-1 flex flex-col gap-1.5 border-t border-rule pt-2">
                <span className="flex justify-between text-[12px] text-muted">
                  <span>Sources</span>
                  <span className={estadoAgente === "fallo" ? "text-risk" : ""}>{notaAgente}</span>
                </span>
                <Logos usadas={usadas} vivo={estadoAgente === "corriendo"} />
              </div>
              <div className="flex flex-col gap-1.5 border-t border-rule pt-2">
                <span className="flex justify-between text-[12px] text-muted">
                  <span>Referees</span>
                  <span>{notaReferentes}</span>
                </span>
                {contactos.slice(0, 3).map((c) => (
                  <FilaReferente key={c.id} contacto={c} />
                ))}
                {contactos.length > 3 && <span className="text-[12px] text-muted">+{contactos.length - 3} more</span>}
              </div>
              <Pie>
                <span className="font-medium text-accent">Open: where each line was checked ⤢</span>
              </Pie>
            </Tarjeta>
          </li>
          <Arista {...aristas[2]} primera={primera} />
          <li className="flex">
            <Tarjeta titulo="Result" iconos={[]} marca={abierto ? "ninguno" : tonoResultado} estado={abierto ? "esperando" : "hecho"}>
              <span className="flex flex-col gap-1 text-[13px]">
                {(["verified", "partial", "unverified", "false"] as const).map((s) => (
                  <span key={s} className="flex items-center gap-1.5">
                    <Marca tono={TONO[s]} className="h-2 w-2" />
                    <span className={`${num} text-ink`}>{n(s)}</span>
                    <span className="text-muted">{STATUS[s].label.toLowerCase()}</span>
                  </span>
                ))}
              </span>
              <Pie>{abierto ? "Provisional" : abiertas ? `${abiertas} still need confirming` : "Final"}</Pie>
            </Tarjeta>
          </li>
        </ol>

        {abierta && (
          <div
            ref={grande}
            role="dialog"
            aria-label={abierta === "registros" ? "Our records" : "Verification agent"}
            className="absolute inset-x-0 top-0 z-10 rounded-panel border-2 border-accent bg-surface shadow-pop"
            style={{ transformOrigin: "top left" }}
          >
            <button
              type="button"
              onClick={cerrar}
              aria-label="Close"
              className="absolute top-3 right-3 z-10 flex h-8 w-8 items-center justify-center rounded-full border border-rule bg-surface text-lg text-muted hover:text-ink"
            >
              ×
            </button>
            <div className={`px-6 pt-5 pb-3 transition-opacity duration-200 ${cerrando ? "opacity-0" : "fc-detalle"}`}>
              {abierta === "registros" ? (
                <DetalleRegistros perfil={perfil} cerradas={cerradasRegistros} abiertas={abiertasRegistros} alAgente={alAgente} onSelect={onSelect} />
              ) : (
                <DetalleAgente
                  perfil={perfil}
                  agente={agente}
                  sinAgente={sinAgente}
                  lineas={lineasAgente}
                  rutas={rutas}
                  usadas={usadas}
                  contactos={contactos}
                  resultadoDe={resultadoDe}
                  onSelect={onSelect}
                />
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * The same flow while the CV is still being read (just uploaded): the first step at work, the rest waiting.
 * Nothing is known yet, so no counts; the profile takes its place as soon as the claims are in.
 */
export function FlujoLeyendo() {
  const espera = <Pie>Waiting for the CV</Pie>;
  return (
    <div
      className="overflow-x-auto rounded-panel border border-rule bg-paper p-5"
      style={{ backgroundImage: "radial-gradient(var(--color-rule) 1px, transparent 1px)", backgroundSize: "16px 16px" }}
    >
      <ol className="grid min-w-[860px] grid-cols-[1fr_56px_1fr_56px_1.55fr_56px_1fr] items-stretch">
        <li className="flex min-h-[260px]">
          <Tarjeta titulo="CV read" iconos={[IconoPdf]} estado="corriendo">
            <span className="text-[13px] text-muted">Picking out each claim: jobs, titles, dates, degrees, certificates.</span>
            <Pie>A few seconds</Pie>
          </Tarjeta>
        </li>
        <Arista n={null} texto="Claims on their way to our records" colores={Array(6).fill("var(--color-accent)")} retraso={0} bucle primera={false} />
        <li className="flex">
          <Tarjeta titulo="Our records" iconos={[IconoCodigo]} estado="esperando">
            {espera}
          </Tarjeta>
        </li>
        <Arista n={null} texto="Nothing sent to the agent yet" colores={[]} retraso={0} bucle={false} primera={false} />
        <li className="flex">
          <Tarjeta titulo="Verification agent" iconos={[IconoWeb, IconoRed]} estado="esperando">
            <Logos usadas={[]} vivo={false} />
            {espera}
          </Tarjeta>
        </li>
        <Arista n={null} texto="No result yet" colores={[]} retraso={0} bucle={false} primera={false} />
        <li className="flex">
          <Tarjeta titulo="Result" iconos={[]} estado="esperando">
            {espera}
          </Tarjeta>
        </li>
      </ol>
    </div>
  );
}

/* —— cards and connections —— */

function Tarjeta({
  titulo,
  iconos,
  estado,
  marca,
  onAbrir,
  refTarjeta,
  children,
}: {
  titulo: string;
  iconos: Icono[];
  estado: EstadoPaso;
  marca?: Tono;
  onAbrir?: () => void;
  refTarjeta?: (el: HTMLElement | null) => void;
  children: ReactNode;
}) {
  const clase = `flex w-full min-w-0 flex-col gap-2 rounded-panel bg-surface p-4 text-left transition-colors duration-[120ms] ${
    estado === "corriendo" ? "border-2 border-accent ring-4 ring-accent-tint" : estado === "omitido" ? "border border-dashed border-control-border" : "border border-rule"
  } ${onAbrir ? "cursor-pointer hover:border-control-border" : ""}`;
  const cuerpo = (
    <>
      <span className="flex items-center justify-between">
        <span className={`flex h-10 items-center gap-1.5 rounded-control px-2.5 ${estado === "omitido" || !iconos.length ? "bg-none-tint text-muted" : "bg-accent-tint text-accent"}`}>
          {iconos.length ? iconos.map((I, i) => <I key={i} className="h-5 w-5" />) : <Marca tono={marca ?? "ninguno"} className="mx-0.5 h-2.5 w-2.5" />}
        </span>
        {estado === "corriendo" ? (
          <Destello />
        ) : marca ? (
          <Marca tono={marca} className="h-2 w-2" />
        ) : estado === "hecho" ? (
          // A step that ran gets a plain tick: green is kept for claims that were confirmed.
          <svg aria-label="Done" role="img" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-muted">
            <path d="M4 8.4l2.6 2.6L12 5.3" />
          </svg>
        ) : (
          <Marca tono={estado === "fallo" ? "riesgo" : "ninguno"} className="h-2 w-2" />
        )}
      </span>
      <span className="mt-1 text-[15px] font-semibold text-ink">{titulo}</span>
      {children}
    </>
  );
  return onAbrir ? (
    <button type="button" ref={refTarjeta} onClick={onAbrir} aria-haspopup="dialog" className={clase}>
      {cuerpo}
    </button>
  ) : (
    <div className={clase}>{cuerpo}</div>
  );
}

function Cifra({ n, unidad, apagada }: { n: number; unidad: string; apagada?: boolean }) {
  return (
    <span className="flex items-baseline gap-1.5">
      <span className={`${num} text-[28px] font-semibold leading-none ${apagada ? "text-muted" : "text-ink"}`}>{n}</span>
      <span className="text-[13px] text-muted">{unidad}</span>
    </span>
  );
}

function Pie({ children }: { children: ReactNode }) {
  return <span className="mt-auto pt-2 text-[13px] text-muted">{children}</span>;
}

/** True only the first time `clave` is seen in this browser (decided after mounting, so server and browser agree). */
function usePrimeraVez(clave: string | null): boolean {
  const [primera, setPrimera] = useState(false);
  useEffect(() => {
    if (!clave) return;
    // Noted and shown on the next tick, so a mount that is undone at once (React's strict mode) doesn't use it up.
    const t = setTimeout(() => {
      try {
        if (localStorage.getItem(clave)) return;
        localStorage.setItem(clave, "1");
      } catch {
        return;
      }
      setPrimera(true);
    }, 0);
    return () => clearTimeout(t);
  }, [clave]);
  return primera;
}

function Arista({ n, texto, colores, retraso, bucle, primera }: { n: number | null; texto: string; colores: string[]; retraso: number; bucle: boolean; primera: boolean }) {
  return (
    <li className="relative flex items-center" title={texto}>
      <span className={`h-0.5 w-full ${n !== 0 ? (bucle ? "bg-accent" : "bg-control-border") : "border-t-2 border-dashed border-rule"}`} />
      <span aria-hidden className={`absolute right-0 h-2.5 w-2.5 rotate-45 border-t-2 border-r-2 ${n !== 0 ? (bucle ? "border-accent" : "border-control-border") : "border-rule"}`} />
      {n !== null && (
        <span className={`absolute left-1/2 -translate-x-1/2 -translate-y-5 rounded-full border border-rule bg-surface px-2 text-[12px] ${num} ${n ? "text-ink" : "text-muted"}`}>
          <span className="sr-only">{texto}</span>
          <span aria-hidden>{n}</span>
        </span>
      )}
      {/* One bead per claim (up to 24), one after another: once, the first time; always into a step at work. */}
      {(bucle || primera ? colores.slice(0, 24) : []).map((c, i) => (
        <span
          key={i}
          aria-hidden
          className={`fc-cuenta pointer-events-none absolute top-1/2 -mt-[5px] h-2.5 w-2.5 rounded-full border-2 border-surface ${bucle ? "fc-cuenta-bucle" : ""}`}
          style={{ background: c, animationDelay: `${bucle ? i * 0.45 : retraso + i * 0.09}s` }}
        />
      ))}
    </li>
  );
}

/** The sources the agent can use, lit when it used them; while it works, the light goes round them. */
function Logos({ usadas, vivo }: { usadas: Fuente[]; vivo: boolean }) {
  const [k, setK] = useState(0);
  useEffect(() => {
    if (!vivo || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setK((x) => (x + 1) % ORDEN.length), 900);
    return () => clearInterval(t);
  }, [vivo]);
  return (
    <span className="flex gap-1">
      {ORDEN.map((f, i) => (
        <LogoFuente key={f} fuente={f} encendida={usadas.includes(f) || (vivo && i <= k)} activa={vivo && i === k} />
      ))}
    </span>
  );
}

function LogoFuente({ fuente, encendida, activa }: { fuente: Fuente; encendida: boolean; activa?: boolean }) {
  const { nombre, logo, Icono: I } = FUENTES[fuente];
  return (
    <span
      title={nombre}
      className={`flex h-7 w-7 items-center justify-center rounded-[7px] border bg-surface transition-[opacity,transform] duration-300 ${encendida ? "opacity-100" : "opacity-30"} ${
        activa ? "-translate-y-0.5 border-accent ring-2 ring-accent-tint" : "border-rule"
      }`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- a 16px logo, no need for the image pipeline */}
      {logo ? <img src={logo} alt={nombre} className="h-4 w-4 object-contain" /> : I && <I className="h-3.5 w-3.5 text-muted" />}
    </span>
  );
}

function FilaReferente({ contacto }: { contacto: ContactoRef }) {
  const canales = canalesDe(contacto);
  const respondido = contacto.estado === "respondido";
  return (
    <span className="flex min-w-0 items-center gap-2 text-[12px]">
      <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold ${respondido ? "bg-ok-tint text-ok" : "bg-review-tint text-review"}`}>
        {iniciales(contacto.referente.nombre)}
      </span>
      <span className="truncate font-medium text-ink">{contacto.referente.nombre}</span>
      <span className="ml-auto flex shrink-0 items-center gap-2">
        {respondido ? (
          <span className="text-ok">Answered</span>
        ) : (
          canales.map((c) => (
            <span key={c.tipo} className={`flex items-center gap-1 ${TEXTO_TONO[c.tono]}`} title={c.texto}>
              {c.tipo === "email" ? <IconoSobre className={`h-3.5 w-3.5 ${c.vivo ? "fc-vuela" : ""}`} /> : <IconoLlamada className={`h-3.5 w-3.5 ${c.vivo ? "fc-suena" : ""}`} />}
              <span className="hidden xl:inline">{c.texto}</span>
            </span>
          ))
        )}
      </span>
    </span>
  );
}

/* —— the cards opened —— */

function CabeceraGrande({ titulo, texto, iconos }: { titulo: string; texto: string; iconos: Icono[] }) {
  return (
    <div className="flex items-center gap-3 pr-10">
      <span className="flex h-10 items-center gap-1.5 rounded-control bg-accent-tint px-2.5 text-accent">
        {iconos.map((I, i) => (
          <I key={i} className="h-5 w-5" />
        ))}
      </span>
      <div>
        <h3 className="text-[20px] font-semibold text-ink">{titulo}</h3>
        <p className="text-[13px] text-muted">{texto}</p>
      </div>
    </div>
  );
}

function Seccion({ titulo, cuenta, children }: { titulo: string; cuenta?: number; children: ReactNode }) {
  return (
    <section className="mt-5">
      <h4 className="mb-2 flex items-center gap-2 text-[13px] font-semibold text-muted">
        {titulo}
        {cuenta !== undefined && <span className={`${num} text-ink`}>{cuenta}</span>}
      </h4>
      {children}
    </section>
  );
}

function ChipFuente({ fuente, texto, paso }: { fuente: Fuente | "registros" | "referentes"; texto?: string; paso?: Paso }) {
  const meta =
    fuente === "registros"
      ? { nombre: "Internal records", Icono: IconoCodigo as Icono, logo: undefined }
      : fuente === "referentes"
        ? { nombre: "Referees", Icono: IconoRed as Icono, logo: undefined }
        : FUENTES[fuente];
  const estilo = !paso
    ? "border border-rule bg-paper text-ink"
    : paso.estado === "fallo"
      ? "border border-rule bg-paper text-muted"
      : `${FONDO_TONO[paso.tono]} ${TEXTO_TONO[paso.tono]} font-medium`;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full py-0.5 pr-2.5 pl-1 text-[12px] ${estilo}`}>
      <span className="flex h-[18px] w-[18px] items-center justify-center rounded-[5px] bg-surface">
        {/* eslint-disable-next-line @next/next/no-img-element -- a small logo */}
        {meta.logo ? <img src={meta.logo} alt="" className="h-3.5 w-3.5 object-contain" /> : meta.Icono && <meta.Icono className="h-3 w-3 text-muted" />}
      </span>
      <span className={paso?.estado === "fallo" ? "line-through decoration-control-border" : ""}>{meta.nombre}</span>
      {paso?.estado === "acierto" && <span aria-hidden>✓</span>}
      {paso?.estado === "espera" && <span aria-hidden>✻</span>}
      {texto && <span className="text-muted">{texto}</span>}
    </span>
  );
}

/** One line of the CV in an opened card: what it claims, how it was checked, and its status. Opens the claim. */
function FilaLinea({ perfil, id, onSelect, ruta, nota }: { perfil: Perfil; id: string; onSelect: (id: string) => void; ruta: ReactNode; nota: string | null }) {
  const ch = perfil.checks[id];
  const item = perfil.itemLabel[perfil.checkItem[id]];
  return (
    <li className="border-t border-rule">
      <button type="button" onClick={() => onSelect(id)} className="grid w-full grid-cols-[minmax(0,260px)_1fr_auto] items-start gap-4 py-3 text-left transition-colors duration-[120ms] hover:bg-none-tint">
        <span className="min-w-0">
          <span className="block text-[14px] font-semibold text-ink">{ch.label}</span>
          <span className="text-[12px] text-muted">
            {item}
            {ch.critical && <span className="ml-1 font-semibold text-review">· Critical</span>}
          </span>
        </span>
        <span className="flex min-w-0 flex-wrap items-center gap-1.5">
          {ruta}
          {nota && <span className="basis-full text-[12px] text-muted">{nota}</span>}
        </span>
        <Estado tono={TONO[ch.status]}>{STATUS[ch.status].label}</Estado>
      </button>
    </li>
  );
}

const notaDe = (ch: Check) => ch.found ?? (ch.sources[0] ? `${ch.sources[0].name}: ${ch.sources[0].detail}` : null);

function DetalleRegistros({ perfil, cerradas, abiertas, alAgente, onSelect }: { perfil: Perfil; cerradas: string[]; abiertas: string[]; alAgente: string[]; onSelect: (id: string) => void }) {
  const { checks } = perfil;
  const falsas = cerradas.filter((id) => checks[id].status === "false");
  const verificadas = cerradas.filter((id) => checks[id].status === "verified");
  const chip = (id: string) => <ChipFuente fuente="registros" paso={{ fuente: "nova", estado: "acierto", tono: TONO[checks[id].status] }} />;
  return (
    <>
      <CabeceraGrande
        titulo="Our records"
        iconos={[IconoCodigo]}
        texto={`${perfil.checkOrder.length} lines read · ${cerradas.length} settled without asking anyone · ${alAgente.length} to the agent · ${abiertas.length} left open`}
      />
      <Seccion titulo="What it checks against">
        <ChipFuente fuente="registros" />
      </Seccion>
      {falsas.length > 0 && (
        <Seccion titulo="False" cuenta={falsas.length}>
          <ul>
            {falsas.map((id) => (
              <FilaLinea key={id} perfil={perfil} id={id} onSelect={onSelect} ruta={chip(id)} nota={notaDe(checks[id])} />
            ))}
          </ul>
        </Seccion>
      )}
      {verificadas.length > 0 && (
        <Seccion titulo="Verified" cuenta={verificadas.length}>
          <ul>
            {verificadas.map((id) => (
              <FilaLinea key={id} perfil={perfil} id={id} onSelect={onSelect} ruta={chip(id)} nota={null} />
            ))}
          </ul>
        </Seccion>
      )}
      <div className="grid grid-cols-2 gap-x-8">
        <Seccion titulo="Sent to the agent" cuenta={alAgente.length}>
          <ListaCorta perfil={perfil} ids={alAgente} onSelect={onSelect} vacio="None: our records settled everything that mattered." />
        </Seccion>
        <Seccion titulo="Left open" cuenta={abiertas.length}>
          <ListaCorta perfil={perfil} ids={abiertas} onSelect={onSelect} vacio="None." />
        </Seccion>
      </div>
      <p className="mt-4 border-t border-rule py-3 text-[12px] text-muted">Lines settled here never reach the agent: it only takes what our records couldn&apos;t settle.</p>
    </>
  );
}

function ListaCorta({ perfil, ids, onSelect, vacio }: { perfil: Perfil; ids: string[]; onSelect: (id: string) => void; vacio: string }) {
  if (!ids.length) return <p className="text-[13px] text-muted">{vacio}</p>;
  return (
    <ul>
      {ids.map((id) => (
        <li key={id} className="border-t border-rule">
          <button type="button" onClick={() => onSelect(id)} className="flex w-full items-center gap-2 py-2 text-left text-[13px] transition-colors duration-[120ms] hover:bg-none-tint">
            <span className="min-w-0 flex-1 truncate text-ink">{perfil.checks[id].label}</span>
            {perfil.checks[id].critical && <span className="text-[12px] font-semibold text-review">Critical</span>}
          </button>
        </li>
      ))}
    </ul>
  );
}

function DetalleAgente({
  perfil,
  agente,
  sinAgente,
  lineas,
  rutas,
  usadas,
  contactos,
  resultadoDe,
  onSelect,
}: {
  perfil: Perfil;
  agente: EstadoAgente | null | undefined;
  sinAgente: boolean;
  lineas: string[];
  rutas: Record<string, Paso[]>;
  usadas: Fuente[];
  contactos: ContactoRef[];
  resultadoDe: (id: string) => ResultadoLinea | undefined;
  onSelect: (id: string) => void;
}) {
  const { checks } = perfil;
  const consultas = agente?.progreso?.llamadas;
  const enviados = contactos.filter((c) => c.estado !== "borrador");
  const resumen = [
    `${agente?.lineas.length ?? 0} lines our records couldn't settle`,
    consultas ? `${consultas} lookups` : null,
    enviados.length ? `${enviados.length} referee${enviados.length === 1 ? "" : "s"} asked` : null,
    "cheapest source first",
  ]
    .filter(Boolean)
    .join(" · ");
  const veces = (f: Fuente) => lineas.filter((id) => rutas[id].some((p) => p.fuente === f)).length;
  return (
    <>
      <CabeceraGrande titulo="Verification agent" iconos={[IconoWeb, IconoRed]} texto={resumen} />
      {agente?.simulado && <p className="mt-3 text-[13px] text-muted">Simulated run: the real agent couldn&apos;t start here, so its steps are played to show how it works. Nothing is searched and no claim changes.</p>}
      {!agente && sinAgente && <p className="mt-3 text-[13px] text-muted">The agent isn&apos;t set up here, so the profile shows what our records found.</p>}
      {agente?.error && <p className="mt-3 text-[13px] text-risk">It failed: {agente.error}.</p>}

      {usadas.length > 0 && (
        <Seccion titulo="Sources it used">
          <span className="flex flex-wrap gap-1.5">
            {usadas.map((f) => (
              <ChipFuente key={f} fuente={f} texto={`${veces(f)} line${veces(f) === 1 ? "" : "s"}`} />
            ))}
          </span>
        </Seccion>
      )}

      {contactos.length > 0 && (
        <Seccion titulo="Referees">
          <div className="grid grid-cols-2 gap-2.5">
            {contactos.map((c) => (
              <TarjetaReferente key={c.id} contacto={c} perfil={perfil} />
            ))}
          </div>
        </Seccion>
      )}

      <Seccion titulo="Where each line was checked">
        {lineas.length ? (
          <ul>
            {lineas.map((id) => (
              <FilaLinea
                key={id}
                perfil={perfil}
                id={id}
                onSelect={onSelect}
                nota={resultadoDe(id)?.found ?? notaDe(checks[id])}
                ruta={rutas[id].map((p, i) => (
                  <span key={i} className="inline-flex items-center gap-1.5">
                    {i > 0 && <span aria-hidden className="text-[11px] text-control-border">→</span>}
                    <ChipFuente fuente={p.fuente} paso={p} />
                  </span>
                ))}
              />
            ))}
          </ul>
        ) : (
          <p className="text-[13px] text-muted">Nothing was left for it: our records settled every claim.</p>
        )}
      </Seccion>
    </>
  );
}

function TarjetaReferente({ contacto: c, perfil }: { contacto: ContactoRef; perfil: Perfil }) {
  const respondido = c.estado === "respondido";
  const sobre = c.preguntas.map((p) => perfil.checks[p.checkId]?.label).filter(Boolean);
  return (
    <div className="grid grid-cols-[36px_1fr_auto] items-center gap-x-3 gap-y-0.5 rounded-[14px] border border-rule p-3">
      <span className={`row-span-2 flex h-9 w-9 items-center justify-center rounded-full text-[12px] font-semibold ${respondido ? "bg-ok-tint text-ok" : "bg-review-tint text-review"}`}>
        {iniciales(c.referente.nombre)}
      </span>
      <span className="truncate text-[14px] font-semibold text-ink">{c.referente.nombre}</span>
      <Estado tono={respondido ? "ok" : c.estado === "borrador" ? "ninguno" : "revisar"}>{respondido ? "Answered" : c.estado === "borrador" ? "Draft" : "Waiting"}</Estado>
      <span className="col-span-2 truncate text-[12px] text-muted">
        {c.referente.rol_actual ? `${c.referente.rol_actual} · ` : ""}overlapped at {c.empresa}
      </span>
      <div className="col-span-3 mt-2 flex flex-col gap-1 border-t border-rule pt-2 text-[12px]">
        {canalesDe(c).map((k) => (
          <span key={k.tipo} className="flex items-center gap-2 text-muted">
            {k.tipo === "email" ? <IconoSobre className={`h-4 w-4 ${TEXTO_TONO[k.tono]} ${k.vivo ? "fc-vuela" : ""}`} /> : <IconoLlamada className={`h-4 w-4 ${TEXTO_TONO[k.tono]} ${k.vivo ? "fc-suena" : ""}`} />}
            <span className="font-medium text-ink">{k.tipo === "email" ? "Email" : "Voice call"}</span>
            <span>{k.texto}</span>
          </span>
        ))}
        {sobre.length > 0 && <span className="text-muted">Asked about: {sobre.join(", ")}</span>}
        {respondido && c.respuesta?.texto && <span className="line-clamp-2 text-ink">“{c.respuesta.texto}”</span>}
      </div>
    </div>
  );
}

/* —— live status line —— */

const FOTOGRAMAS = ["·", "✢", "✳", "✶", "✻", "✽", "✻", "✶", "✳", "✢"];

/** The turning glyph of a step at work. Still for reduced motion. */
function Destello() {
  const [k, setK] = useState(4);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setK((x) => (x + 1) % FOTOGRAMAS.length), 120);
    return () => clearInterval(t);
  }, []);
  return (
    <span aria-hidden className="inline-block w-4 shrink-0 text-center font-mono text-accent">
      {FOTOGRAMAS[k]}
    </span>
  );
}

function reloj(desde: string, ahora: number): string {
  const s = Math.max(0, Math.round((ahora - new Date(desde).getTime()) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** The phase the check is in, for the live line and the list of applicants. */
export type Fase = "leyendo" | "arranque" | "cola" | "agente" | "emails" | "escribiendo" | "esperando";

// What the live line says in each phase. They take turns every few seconds, the way a terminal says it's
// still thinking: plain first, then with a little humour. Never about the candidate, never a guess at the outcome.
const FRASES: Record<Fase, string[]> = {
  leyendo: ["Reading the CV", "Picking out every claim", "Untangling the dates", "Reading between the lines"],
  arranque: ["Starting the verification agent", "Waking up the verification agent", "Pouring the agent a coffee", "Sharpening the pencils"],
  cola: ["Queued behind other CVs; it starts on its own", "Waiting our turn, politely", "Other CVs got here first"],
  agente: ["Checking what our records couldn't settle", "Following the paper trail", "Cross-checking dates", "Asking Nova nicely", "Squinting at job titles", "Comparing notes with the web"],
  emails: ["Looking up the referees' email addresses in Nova", "Finding the right inbox", "Hunting down email addresses"],
  escribiendo: ["Writing to referees about the critical claims", "Drafting a polite email", "Choosing the right words"],
  esperando: ["Waiting for referees to answer", "Referees are busy people", "Refreshing the inbox, again", "Giving them time to reply", "Keeping an eye on the inbox"],
};
const CADA_MS = 3500;

/** Takes turns through a phase's phrases, starting on the plain one; back to it when the phase changes. */
function useFrase(fase: Fase): string {
  const [i, setI] = useState(0);
  const [de, setDe] = useState(fase);
  if (de !== fase) {
    setDe(fase);
    setI(0);
  }
  useEffect(() => {
    const t = setInterval(() => setI((x) => x + 1), CADA_MS);
    return () => clearInterval(t);
  }, [fase]);
  const frases = FRASES[fase];
  return frases[i % frases.length];
}

/** The phase a candidate's check is in, from what the server knows; null once nothing is running. */
export function faseDe(c: { agente?: EstadoAgente | null; emails?: { estado: string } | null; referentes?: ContactoRef[] | null }): Fase | null {
  if (c.agente?.estado === "corriendo") return "agente";
  if (c.agente?.estado === "en_cola") return "cola";
  if (c.emails?.estado === "corriendo") return "emails";
  if ((c.referentes ?? []).some((ct) => ct.estado === "enviado")) return "esperando";
  return null;
}

/** In a list of applicants: a check still running says just that, so the row doesn't look finished. */
export function EnCursoFila({ fase }: { fase: Fase }) {
  return (
    <span className="inline-flex items-center gap-1.5" title={FRASES[fase][0]}>
      <Destello />
      <span className="text-ink">Still verifying…</span>
    </span>
  );
}

/**
 * The live line, in place of the summary while anything is still running. The phrase says the phase (see
 * FRASES); after it, in grey, the facts: the agent's latest lookup, how many claims are done and the time it
 * has been at it, or `detalle` for the steps after the agent. `fase` is given for those steps; the agent's
 * own phases come from `agente`. Pressing the line unfolds the flow (`onAlternar`, `abierto`).
 */
export function EnCurso({
  agente,
  fase: dada,
  detalle,
  onAlternar,
  abierto = false,
}: {
  agente: EstadoAgente | null | undefined;
  fase?: Fase;
  detalle?: string;
  onAlternar?: () => void;
  abierto?: boolean;
}) {
  const [ahora, setAhora] = useState<number | null>(null);
  // Set only in the browser (after the first second), so server and browser render the same.
  useEffect(() => {
    const t = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const fase: Fase = dada ?? (!agente ? "arranque" : agente.estado === "en_cola" ? "cola" : "agente");
  const frase = useFrase(fase);
  const prog = agente?.progreso;
  const ids = agente?.lineas ?? [];
  const hechas = ids.filter((id) => agente?.resultados?.some((r) => r.id === id) || prog?.lineas[id]?.estado === "hecha").length;
  const ultimo = prog?.actividad.at(-1);
  const fallo = !dada && (ultimo?.ok === false || ultimo?.tipo === "error");
  const meta = dada
    ? detalle
    : [
        agente?.simulado ? "simulated" : null,
        fase === "agente" ? ultimo?.texto : null,
        agente?.estado === "corriendo" && ids.length ? `${hechas} of ${ids.length} claims` : null,
        agente && ahora ? reloj(agente.creado, ahora) : null,
      ]
        .filter(Boolean)
        .join(" · ");

  const linea = (
    <>
      <Destello />
      <span className="min-w-0 truncate">
        <span className={fallo ? "text-risk" : "text-ink"}>{frase}…</span>
        {meta && <span className={`text-muted ${num} text-[13px]`}> ({meta})</span>}
      </span>
    </>
  );

  return (
    <div role="status" className="flex min-h-[27px] items-center text-[15px]">
      {onAlternar ? (
        <button
          type="button"
          onClick={onAlternar}
          aria-expanded={abierto}
          title={abierto ? "Hide the checking flow" : "See the checking flow"}
          className="group -mx-2 flex min-w-0 max-w-full items-center gap-2 rounded-control px-2 py-1 text-left transition-colors duration-[120ms] hover:bg-none-tint"
        >
          {linea}
          <span aria-hidden className={`shrink-0 text-muted transition-transform duration-[120ms] group-hover:text-ink ${abierto ? "rotate-180" : ""}`}>
            ▾
          </span>
        </button>
      ) : (
        <p className="flex min-w-0 items-center gap-2">{linea}</p>
      )}
    </div>
  );
}

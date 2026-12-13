"use client";
// How a candidate's CV was checked, drawn as a flow of steps (like a workflow canvas): the CV read into
// claims, our own records, the verification agent on the web and Nova, the referees, and the result.
// Each step shows how many claims reached it and what it settled; clicking one lists those claims, and
// each claim opens the same "how we checked" sheet as the CV. Also the one-line live status shown under
// the application's pipeline while the check runs (EnCurso).
import { useEffect, useState, type ComponentType } from "react";
import { STATUS, statusOrder, type Perfil, type Status } from "@/app/candidate-profile/data";
import { IconoChat, IconoCodigo, IconoPdf, IconoRed, IconoWeb } from "@/app/login/iconos";
import { Estado, etiquetaSeccion, Marca, num, type Tono } from "@/components/ui";
import type { EstadoAgente } from "@/lib/agente";
import type { ContactoRef } from "@/lib/referentes";
import { AgentClaims } from "./AgentPanel";

const TONO: Record<Status, Tono> = { verified: "ok", partial: "revisar", false: "riesgo", unverified: "ninguno" };

type Paso = "cv" | "registros" | "agente" | "referentes" | "resultado";
type EstadoPaso = "hecho" | "corriendo" | "esperando" | "omitido" | "fallo";
type Icono = ComponentType<{ className?: string }>;

interface Nodo {
  id: Paso;
  titulo: string;
  iconos: Icono[];
  cifra: number | null;
  unidad: string;
  estado: EstadoPaso;
  nota: string;
}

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
}

const TONO_ESTADO: Record<EstadoPaso, Tono> = { hecho: "ok", corriendo: "pendiente", esperando: "ninguno", omitido: "ninguno", fallo: "riesgo" };

export function FlujoVerificacion({ perfil, agente, sinAgente, contactos, pendiente, buscandoEmails, escribiendo, onSelect }: DatosFlujo) {
  const { checks, checkOrder, revision } = perfil;
  const total = checkOrder.length;
  const alAgente = agente?.lineas ?? [];
  const setAgente = new Set(alAgente);
  const enviados = contactos.filter((c) => c.estado !== "borrador");
  const preguntadas = [...new Set(enviados.flatMap((c) => c.preguntas.map((p) => p.checkId)))].filter((id) => checks[id]);
  const porReferente = new Set(checkOrder.filter((id) => checks[id].sources.some((s) => s.kind === "Reference")));
  const enRegistros = checkOrder.filter((id) => !setAgente.has(id) && !preguntadas.includes(id));
  const criticas = checkOrder.filter((id) => checks[id].critical).length;
  // "Settled" means an answer either way (confirmed or contradicted); doubtful and unverified claims stay open.
  const cerrada = (id: string) => checks[id].status === "verified" || checks[id].status === "false";
  const cerradasRegistros = enRegistros.filter(cerrada).length;
  const abiertasRegistros = enRegistros.length - cerradasRegistros;
  const abiertas = checkOrder.filter((id) => !cerrada(id)).length;
  const falsas = checkOrder.filter((id) => checks[id].status === "false").length;
  // The result's colour is the worst thing found, not "the step ran".
  const tonoResultado: Tono = falsas ? "riesgo" : abiertas ? "revisar" : "ok";
  const resultados = agente?.resultados ?? [];
  const conEvidencia = resultados.filter((r) => r.status !== "unverified" && r.sources.length).length;
  const hechas = alAgente.filter((id) => resultados.some((r) => r.id === id) || agente?.progreso?.lineas[id]?.estado === "hecha").length;

  const donde = (id: string) =>
    porReferente.has(id) ? "Referee" : setAgente.has(id) && resultados.some((r) => r.id === id && r.sources.length) ? "Agent" : "Our records";

  // The agent step.
  const ag: Pick<Nodo, "estado" | "nota"> = !agente
    ? sinAgente
      ? { estado: "omitido", nota: "Not set up here" }
      : { estado: "esperando", nota: "Starting" }
    : agente.estado === "en_cola"
      ? { estado: "esperando", nota: "Queued" }
      : agente.estado === "corriendo"
        ? { estado: "corriendo", nota: `${agente.simulado ? "Simulated · " : ""}${hechas} of ${alAgente.length} done` }
        : agente.estado === "error"
          ? { estado: "fallo", nota: "Failed" }
          : alAgente.length
            ? { estado: "hecho", nota: agente.simulado ? "Simulated · no evidence" : `Evidence for ${conEvidencia}` }
            : { estado: "omitido", nota: "Nothing left to check" };

  // The referees step.
  const respondidos = enviados.filter((c) => c.estado === "respondido").length;
  const plan = perfil.referentes;
  const ref: Pick<Nodo, "estado" | "nota"> = escribiendo
    ? { estado: "corriendo", nota: "Writing to them" }
    : buscandoEmails
    ? { estado: "corriendo", nota: "Finding their emails" }
    : enviados.length
      ? respondidos === enviados.length
        ? { estado: "hecho", nota: `${respondidos} answered` }
        : { estado: "corriendo", nota: `${respondidos} of ${enviados.length} answered` }
      : pendiente
        ? { estado: "esperando", nota: "Waits for the agent" }
        : !plan?.aPreguntar
          ? { estado: "omitido", nota: "Nobody to ask" }
          : { estado: "esperando", nota: "Not asked yet" };

  const abierto = ag.estado === "corriendo" || ag.estado === "esperando" || ref.estado === "corriendo" || (pendiente && ref.estado === "esperando");
  const nodos: Nodo[] = [
    { id: "cv", titulo: "CV read", iconos: [IconoPdf], cifra: total, unidad: total === 1 ? "claim" : "claims", estado: "hecho", nota: criticas ? `${criticas} critical` : "Claims extracted" },
    { id: "registros", titulo: "Our records", iconos: [IconoCodigo], cifra: cerradasRegistros, unidad: "settled", estado: "hecho", nota: abiertasRegistros ? `${abiertasRegistros} left open` : "By code" },
    { id: "agente", titulo: "Verification agent", iconos: [IconoWeb, IconoRed], cifra: alAgente.length, unidad: "checked", ...ag },
    { id: "referentes", titulo: "Referees", iconos: [IconoChat], cifra: preguntadas.length, unidad: "asked about", ...ref },
    { id: "resultado", titulo: "Result", iconos: [], cifra: null, unidad: "", estado: abierto ? "esperando" : "hecho", nota: abierto ? "Provisional" : abiertas ? `${abiertas} still need confirming` : "Final" },
  ];
  // What flows along each edge: claims into the step on its right.
  const aristas = [
    { n: total, texto: `${total} claims read from the CV` },
    { n: alAgente.length, texto: `${alAgente.length} claims our records couldn't settle, sent to the agent` },
    { n: preguntadas.length, texto: `${preguntadas.length} critical claims still open, sent to referees` },
    { n: total, texto: `${total} claims in the result` },
  ];

  const porDefecto: Paso = nodos.find((n) => n.estado === "corriendo")?.id ?? "resultado";
  const [sel, setSel] = useState<Paso | null>(null);
  const activo = sel ?? porDefecto;
  const n = (s: Status) => checkOrder.filter((id) => checks[id].status === s).length;

  return (
    <div className="flex flex-col gap-4">
      {/* The canvas: steps left to right, with how many claims travel along each connection. */}
      <div
        className="overflow-x-auto rounded-panel border border-rule bg-paper p-5"
        style={{ backgroundImage: "radial-gradient(var(--color-rule) 1px, transparent 1px)", backgroundSize: "16px 16px" }}
      >
        {/* Five equal columns for the steps, a fixed one for each connection between them. */}
        <ol className="grid min-w-[660px] grid-cols-[1fr_40px_1fr_40px_1fr_40px_1fr_40px_1fr] items-stretch">
          {nodos.map((nodo, k) => (
            <li key={nodo.id} className={`flex items-stretch ${k > 0 ? "col-span-2" : ""}`}>
              {k > 0 && <Arista n={aristas[k - 1].n} texto={aristas[k - 1].texto} vivo={nodo.estado === "corriendo"} />}
              <button
                type="button"
                onClick={() => setSel(nodo.id)}
                aria-pressed={activo === nodo.id}
                className={`flex h-full min-w-0 flex-1 flex-col gap-2 rounded-panel border bg-surface p-3 text-left shadow-soft transition-colors duration-[120ms] hover:bg-none-tint ${
                  activo === nodo.id ? "border-accent ring-2 ring-accent" : nodo.estado === "omitido" ? "border-dashed border-control-border" : "border-rule"
                }`}
              >
                <span className="flex items-center justify-between">
                  <span className={`flex h-8 items-center gap-1 rounded-control px-1.5 ${nodo.estado === "omitido" ? "bg-none-tint text-muted" : "bg-accent-tint text-accent"}`}>
                    {nodo.iconos.length ? nodo.iconos.map((I, i) => <I key={i} className="h-5 w-5" />) : <Marca tono={nodo.estado === "hecho" ? tonoResultado : "ninguno"} className="mx-1 h-2.5 w-2.5" />}
                  </span>
                  {nodo.estado === "corriendo" ? (
                    <Destello />
                  ) : nodo.id === "resultado" ? (
                    <Marca tono={nodo.estado === "hecho" ? tonoResultado : "ninguno"} className="h-2 w-2" />
                  ) : nodo.estado === "hecho" ? (
                    // A step that ran gets a plain tick: green is kept for claims that were confirmed.
                    <svg aria-label="Done" role="img" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-muted">
                      <path d="M4 8.4l2.6 2.6L12 5.3" />
                    </svg>
                  ) : (
                    <Marca tono={TONO_ESTADO[nodo.estado]} className="h-2 w-2" />
                  )}
                </span>
                <span className="text-[13px] font-semibold text-ink">{nodo.titulo}</span>
                {nodo.id === "resultado" ? (
                  <span className="flex flex-col gap-0.5 text-[12px]">
                    {(["verified", "partial", "unverified", "false"] as const).map((s) => (
                      <span key={s} className="flex items-center gap-1.5">
                        <Marca tono={TONO[s]} className="h-2 w-2" />
                        <span className={`${num} text-ink`}>{n(s)}</span>
                        <span className="text-muted">{STATUS[s].label.toLowerCase()}</span>
                      </span>
                    ))}
                  </span>
                ) : (
                  <span className="flex items-baseline gap-1.5">
                    <span className={`${num} text-[22px] font-semibold leading-none ${nodo.estado === "omitido" ? "text-muted" : "text-ink"}`}>{nodo.cifra}</span>
                    <span className="text-[12px] text-muted">{nodo.unidad}</span>
                  </span>
                )}
                <span className={`mt-auto text-[12px] ${nodo.estado === "fallo" ? "text-risk" : "text-muted"}`}>{nodo.nota}</span>
              </button>
            </li>
          ))}
        </ol>
      </div>

      {/* The selected step: what it does, and the claims it handled. */}
      <section className="flex flex-col gap-3" aria-live="polite">
        {activo === "cv" && (
          <>
            <Cabecera titulo="CV read" texto={`Claude read the CV into ${total} claims, one per checkable fact. ${criticas ? `${criticas} are marked critical for this role, from what the position asks for.` : ""}`} />
            {revision && (
              <div className="flex flex-col gap-1 text-[13px]">
                <p className={etiquetaSeccion}>Embellishment risk: {revision.riesgo}</p>
                {revision.motivos.length > 0 && (
                  <ul className="list-disc pl-5 text-muted">
                    {revision.motivos.map((m, i) => (
                      <li key={i}>{m}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            <Claims ids={checkOrder.filter((id) => checks[id].critical)} perfil={perfil} onSelect={onSelect} vacio="No claim is critical for this role." />
          </>
        )}
        {activo === "registros" && (
          <>
            <Cabecera
              titulo="Our records"
              texto={`Every claim is first checked by code against the employers' records, public registries and who worked with whom, and against checks we already made. ${cerradasRegistros} were settled here${abiertasRegistros ? `, ${abiertasRegistros} stayed open with no evidence either way` : ""}; ${alAgente.length} went on to the agent.`}
            />
            <Claims ids={enRegistros} perfil={perfil} onSelect={onSelect} vacio="None: every claim needed more than our records." />
          </>
        )}
        {activo === "agente" && (
          <>
            <Cabecera
              titulo="Verification agent"
              texto={
                ag.estado === "omitido" && !agente
                  ? "The agent isn't set up here, so the profile shows what our records found."
                  : `${agente?.simulado ? "Simulated run: the real agent couldn't start here, so these steps are played to show how it works. Nothing is searched and no claim changes. " : ""}An agent searches the web and the Nova network for the claims our records couldn't settle, and keeps every source it used.${agente?.progreso ? ` ${agente.progreso.llamadas} lookups so far.` : ""}${agente?.error ? ` It failed: ${agente.error}.` : ""}`
              }
            />
            {agente && alAgente.length > 0 ? (
              <div className="rounded-panel border border-rule bg-surface px-4 py-1">
                <AgentClaims agente={agente} perfil={perfil} sinAgente={sinAgente} />
              </div>
            ) : (
              agente && <p className="text-[13px] text-muted">Nothing was left for it: our records settled every claim.</p>
            )}
          </>
        )}
        {activo === "referentes" && (
          <>
            <Cabecera
              titulo="Referees"
              texto="Critical claims that are still open after the agent go to people who worked with the candidate, never at their current company. They answer by chat or voice, and their answer settles the claim."
            />
            {enviados.length > 0 && (
              <ul className="flex flex-col gap-1 text-[13px]">
                {enviados.map((c) => (
                  <li key={c.id} className="flex items-center gap-2">
                    <Marca tono={c.estado === "respondido" ? "ok" : "pendiente"} className="h-2 w-2" />
                    <span className="font-medium text-ink">{c.referente.nombre}</span>
                    <span className="text-muted">
                      · {c.empresa} · {c.estado === "respondido" ? "answered" : "waiting"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <Claims ids={preguntadas} perfil={perfil} onSelect={onSelect} vacio={ref.nota === "Waits for the agent" ? "Nobody asked yet: it waits until the agent is done." : "No claim went to referees."} />
          </>
        )}
        {activo === "resultado" && (
          <>
            <Cabecera
              titulo="Result"
              texto={`${n("verified")} of ${total} claims verified.${abierto ? " Still provisional: some steps haven't finished." : ""} Ordered by risk, with the step that settled each one.`}
            />
            <Claims
              ids={[...checkOrder].sort((a, b) => statusOrder.indexOf(checks[a].status) - statusOrder.indexOf(checks[b].status))}
              perfil={perfil}
              onSelect={onSelect}
              donde={donde}
              vacio="No claims."
            />
          </>
        )}
      </section>
    </div>
  );
}

function Arista({ n, texto, vivo }: { n: number; texto: string; vivo: boolean }) {
  return (
    <span className="relative flex w-10 shrink-0 items-center" title={texto}>
      <span className={`h-0.5 w-full ${n ? (vivo ? "bg-accent" : "bg-control-border") : "border-t-2 border-dashed border-rule"}`} />
      <span aria-hidden className={`absolute right-0 h-2 w-2 translate-x-px rotate-45 border-t-2 border-r-2 ${n ? (vivo ? "border-accent" : "border-control-border") : "border-rule"}`} />
      <span className={`absolute left-1/2 -translate-x-1/2 -translate-y-3.5 rounded-full border border-rule bg-surface px-1.5 text-[11px] ${num} ${n ? "text-ink" : "text-muted"}`}>
        <span className="sr-only">{texto}</span>
        <span aria-hidden>{n}</span>
      </span>
    </span>
  );
}

function Cabecera({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <div className="flex flex-col gap-1">
      <h3 className="text-base font-semibold text-ink">{titulo}</h3>
      <p className="max-w-2xl text-sm text-muted">{texto}</p>
    </div>
  );
}

function Claims({ ids, perfil, onSelect, donde, vacio }: { ids: string[]; perfil: Perfil; onSelect: (id: string) => void; donde?: (id: string) => string; vacio: string }) {
  if (!ids.length) return <p className="text-[13px] text-muted">{vacio}</p>;
  return (
    <ul className="flex flex-col rounded-panel border border-rule bg-surface">
      {ids.map((id) => {
        const ch = perfil.checks[id];
        const item = perfil.itemLabel[perfil.checkItem[id]];
        return (
          <li key={id} className="border-t border-rule first:border-t-0">
            <button
              type="button"
              onClick={() => onSelect(id)}
              className="flex min-h-11 w-full flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-left transition-colors duration-[120ms] hover:bg-none-tint"
            >
              <span className="min-w-0 flex-1 text-sm text-ink">
                {ch.label}
                {item && <span className="text-muted"> · {item}</span>}
                {ch.critical && <span className="ml-2 text-[12px] font-semibold text-review">Critical</span>}
              </span>
              {donde && <span className="text-[12px] text-muted">{donde(id)}</span>}
              <Estado tono={TONO[ch.status]}>{STATUS[ch.status].label}</Estado>
            </button>
          </li>
        );
      })}
    </ul>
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
export type Fase = "arranque" | "cola" | "agente" | "emails" | "escribiendo" | "esperando";

// What the live line says in each phase. They take turns every few seconds, the way a terminal says it's
// still thinking: plain first, then with a little humour. Never about the candidate, never a guess at the outcome.
const FRASES: Record<Fase, string[]> = {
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

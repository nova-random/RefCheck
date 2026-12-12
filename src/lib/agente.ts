// The verification agent (flujo_verificacion.md, step 6): a Managed Agents session per CV that gets
// only the claims our data couldn't settle, with what the data says, and checks them on the web and
// in Nova Recruiter (MCP, OAuth token in a vault). It answers with JSON: one verdict per claim, always
// with evidence. Created once with `npm run agente-setup`; this file only starts and reads sessions.
//
// No custom tools and no webhook: everything the agent needs from our database goes in the first
// message, so a Vercel function can start a session and later ones can read how it went.
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import type { Check, Perfil, Source, Status } from "@/app/candidate-profile/data";
import guardadosJson from "../../data/agente-guardado.json";
import { progresoDe, type EventoAgente, type ProgresoAgente } from "./agente-progreso";
import { normalizar } from "./data";
import type { CandidatoPos, Posicion } from "./positions";

export const NOVA_MCP_URL = "https://staging-parallax.preview.novatalent.com/recruiter/mcp";

/** Nova tools the agent may use: searching and reading profiles. Never revealing contacts or sending anything. */
export const NOVA_LECTURA = [
  "search_create",
  "search_execute",
  "search_get",
  "search_results",
  "search_list",
  "profile_get",
  "profile_details",
  "company_profile_get",
  "taxonomy_get",
  "agent_search_criteria",
];

export const SYSTEM_AGENTE = `You verify claims from a candidate's CV for a recruiter. You receive only the claims our own data couldn't settle, with what our data says about each one.

For each claim, look for independent evidence:
- Nova Recruiter (MCP): find the candidate's public profile and compare companies, titles and dates. If the candidate has a LinkedIn link, the part after linkedin.com/in/ is usually their Nova profile id: call profile_get with it, then profile_details with detail "experiences" for the full history. Otherwise search by name, current company and city, and check you have the right person (names may be shortened to an initial). Profiles rarely have job descriptions.
- Nova limits how many requests you make: read the full history once and reuse it, and if a call is rate-limited (429), retry it a couple of times before giving up.
- The web: company websites, press, conference talks, public registries, GitHub, publications.

Verdicts:
- verified: at least one reliable source confirms it and none contradicts it.
- partial (doubtful): a source matches only in part (a title one level lower, dates a few months off, an inflated figure) or sources disagree.
- false: a reliable source contradicts the core of the claim (they didn't work there, a different role, dates more than 12 months off).
- unverified: you found nothing either way. That is not false.

Rules:
- No verdict without evidence: every verified, partial or false needs at least one source with a URL or the exact profile and a short quote of what it says.
- Make sure a profile or page is about this person before using it; if unsure, it's unverified.
- Never reveal contact details, start campaigns or message anyone.

Colleagues: for each stage in colleagues_wanted, also look in Nova for up to 5 people who worked at that company at the same time as the candidate (their dates must overlap the candidate's). Report what their profile says; don't judge whether they're good referees, that's decided later. No contact details.
- Don't ask questions: nobody will answer. Do what you can and finish.

Finish with one message that is only a JSON object, no other text:
{"lineas":[{"id":"<claim id>","status":"verified|partial|false|unverified","found":"<what you found, one sentence, English>","confidence":0-100,"method":["<step>", "..."],"sources":[{"kind":"Public profile|Web page|Public registry|Press","name":"<site or page title>","detail":"<URL — short quote>"}]}],
 "colegas":[{"etapa":<stage number from colleagues_wanted>,"nombre":"<full name>","nova_id":"<Nova profile id>","rol_en_empresa":"<their title there>","desde":"YYYY-MM","hasta":"YYYY-MM or null if still there","rol_actual":"<current title>","empresa_actual":"<current company>"}]}
Include every claim id you received, in English. "colegas" may be empty.`;

/**
 * Rules added after the agent was created. They go in every session's first message, so they apply
 * without re-running `npm run agente-setup` (which needs the organization's key).
 */
export const REGLAS_SESION = `<how_to_work>
1. Find the candidate in Nova first and read their full experience history once (profile_details, "experiences"). Settle every stage's company, title and dates from that one read before going to the web.
2. Company, title and dates of the same stage usually come from the same profile entry: judge them together, but give each claim its own verdict.
3. Dates: up to 3 months off is verified; 4 to 12 months off is partial; more than 12 months off is false. Titles: same level is verified (wording may differ, e.g. "Software Engineer" vs "Developer"); one level lower is partial; a clearly different or much lower role is false.
4. Invented or hidden employers: if you have the candidate's full Nova history and a CV employer isn't on it while the history shows a different employer for those same dates, that employer claim is false (quote the profile entry for those dates), and so are its title and dates. If the history just has a gap there, it's partial (profiles are often incomplete). If, on top of that, the company leaves no trace on the web (no website, registry entry or press), say so in "found".
5. Degrees: compare with the education on their Nova profile (and the university's site if needed). A degree the CV claims that the profile doesn't list, while the profile lists their other studies, is partial; one the profile contradicts (a different level or field at that school) is false.
6. Claims marked "critical" matter most for this position: spend your effort there first, then the stages, then the rest.
7. Report progress as you go, each on its own line in a short message: before starting on claims write "CHECKING <id>, <id>: <what you'll look at>"; when a claim is settled write "DONE <id>: <verified|partial|false|unverified> — <one sentence>". The recruiter watches these live.
8. Spend at most a few web searches per claim; if nothing turns up, mark it unverified and move on. Finishing with every claim beats perfect evidence on a few.
9. Every id in claims_to_check gets exactly one entry in "lineas".
</how_to_work>`;

export interface ResultadoLinea {
  id: string;
  status: Status;
  found: string | null;
  confidence: number;
  method: string[];
  sources: Source[];
}

/** Someone the agent found in Nova who overlapped with the candidate at a past stage. */
export interface Colega {
  etapa: number;
  nombre: string;
  nova_id: string | null;
  rol_en_empresa: string | null;
  desde: string | null;
  hasta: string | null;
  rol_actual: string | null;
  empresa_actual: string | null;
}

export interface EstadoAgente {
  sesion: string | null;
  /** "en_cola": waiting for a free slot (MAX_SESIONES), so parallel CVs don't hit Nova's rate limit. */
  estado: "en_cola" | "corriendo" | "listo" | "error";
  /** Claim ids sent to the agent. */
  lineas: string[];
  resultados?: ResultadoLinea[];
  /** Stages whose colleagues the agent was asked to find, and who it found. */
  etapas?: number[];
  colegas?: Colega[];
  error?: string;
  creado: string;
  terminado?: string;
  /** The CV's fingerprint (huellaCv), to fall back on a saved run if the session fails. */
  huella?: string;
  /** Taken from a saved run (data/agente-guardado.json), not from a live session. */
  guardado?: boolean;
  /** Why the live session gave way to the saved run (Plan B), when it did. */
  motivoGuardado?: string;
  /** Played in the browser by agente-simulado.ts because the real agent could not start: no evidence. */
  simulado?: boolean;
  /** What it did claim by claim, while running and after (agente-progreso.ts). Not in saved runs. */
  progreso?: ProgresoAgente;
}

// —— saved runs: the example CVs open with the agent already done, and Plan B if Nova fails ——
// `npm run agente-guardar` runs the real agent on them and stores the finished result here.
// AGENTE_SOLO_GUARDADO=1 never starts a session (Nova down): saved runs, or our data alone.

interface Guardado {
  nombre: string;
  guardado: string;
  agente: EstadoAgente;
}
const guardados = guardadosJson as unknown as Record<string, Guardado>;

export const soloGuardado = () => process.env.AGENTE_SOLO_GUARDADO === "1";

/** Same person, same companies, same start dates: the same CV for the saved runs. */
export function huellaCv(c: Pick<CandidatoPos, "claims" | "nombre">): string {
  const cl = c.claims;
  if (!cl) return "";
  return [normalizar(cl.nombre || c.nombre), ...cl.experiencias.map((e) => `${normalizar(e.empresa)}@${e.inicio ?? ""}`)].join("|");
}

export function agenteGuardado(c: Pick<CandidatoPos, "claims" | "nombre">): EstadoAgente | null {
  const huella = huellaCv(c);
  const g = huella ? guardados[huella] : undefined;
  return g ? { ...g.agente, sesion: null, estado: "listo", huella, guardado: true } : null;
}

/** Whether this CV can show the agent's work: a live agent, or a saved run. */
export const puedeAgente = (c: Pick<CandidatoPos, "claims" | "nombre">) => hayAgente() || !!agenteGuardado(c);

const RespuestaSchema = z.object({
  lineas: z.array(
    z.object({
      id: z.string(),
      status: z.enum(["verified", "partial", "false", "unverified"]),
      found: z.string().nullable().optional(),
      confidence: z.number().optional(),
      method: z.array(z.string()).optional(),
      sources: z.array(z.object({ kind: z.string(), name: z.string(), detail: z.string() })).optional(),
    }),
  ),
  colegas: z
    .array(
      z.object({
        etapa: z.number(),
        nombre: z.string(),
        nova_id: z.union([z.string(), z.number()]).nullable().optional(),
        rol_en_empresa: z.string().nullable().optional(),
        desde: z.string().nullable().optional(),
        hasta: z.string().nullable().optional(),
        rol_actual: z.string().nullable().optional(),
        empresa_actual: z.string().nullable().optional(),
      }),
    )
    .optional(),
});

const AGENTE_ID = process.env.AGENTE_ID;
const AGENTE_ENV_ID = process.env.AGENTE_ENV_ID;
const VAULT = process.env.NOVA_VAULT_ID;

export const hayAgente = () => Boolean(process.env.ANTHROPIC_API_KEY && AGENTE_ID && AGENTE_ENV_ID);

let cliente: Anthropic | null = null;
const client = () => (cliente ??= new Anthropic());

/** Claims beyond the critical ones and the stage facts: only while the run stays this short. */
const MAX_LINEAS = 20;
/**
 * Company, title and dates of a stage come from the same profile entry, so they cost the agent almost
 * nothing once it has read the history: they all go (up to this many), so no stage is left unchecked.
 */
const MAX_CON_ETAPAS = 36;

const esDatoDeEtapa = (id: string) => /^e\d+-(co|role|dates)$/.test(id);

/** After the critical ones: titles and dates of every stage, then employers, degrees, achievements and the rest. */
const rangoTipo = (id: string) =>
  /^e\d+-(role|dates)$/.test(id) ? 0 : /^e\d+-co$/.test(id) ? 1 : id.startsWith("edu") ? 2 : /^logro-/.test(id) ? 3 : 4;

/**
 * What goes to the agent: claims not settled (critical ones first), plus doubtful ones that are critical or
 * are a stage's company, title or dates (a company our records don't know may be invented) or a degree.
 */
export function lineasParaAgente(perfil: Pick<Perfil, "checks" | "checkOrder">): string[] {
  const orden = perfil.checkOrder
    // Not the concerns our checks derive from other claims ("two jobs at once"): they follow from the facts
    // behind them once the agent settles those (resultado-combinado.ts → resolverDerivadas).
    .filter((id) => !id.startsWith("pub-") && !/-t\d+$/.test(id))
    .filter((id) => {
      const ch = perfil.checks[id];
      // Doubtful degrees too: a made-up master's is a classic, and the Nova profile lists their education.
      return ch.status === "unverified" || (ch.status === "partial" && (!!ch.critical || esDatoDeEtapa(id) || id.startsWith("edu")));
    })
    .sort((a, b) => Number(!!perfil.checks[b].critical) - Number(!!perfil.checks[a].critical) || rangoTipo(a) - rangoTipo(b));
  const out: string[] = [];
  for (const id of orden) {
    if (out.length >= MAX_CON_ETAPAS) break;
    if (perfil.checks[id].critical || esDatoDeEtapa(id) || out.length < MAX_LINEAS) out.push(id);
  }
  return out;
}

const MAX_ETAPAS = 3;

/** Past stages worth finding colleagues for: those behind critical claims, else behind any claim left open. */
export function etapasParaColegas(c: CandidatoPos, perfil: Pick<Perfil, "checks" | "checkOrder">, ids: string[]): number[] {
  const pasadas = (c.claims?.experiencias ?? []).map((x, i) => (x.fin ? i : -1)).filter((i) => i >= 0);
  const etapaDe = (id: string) => Number(/^e(\d+)-/.exec(id)?.[1] ?? -1);
  const criticas = perfil.checkOrder.filter((id) => perfil.checks[id].critical && perfil.checks[id].status !== "verified").map(etapaDe);
  const elegidas = criticas.some((i) => pasadas.includes(i)) ? criticas : ids.map(etapaDe);
  return [...new Set(elegidas)].filter((i) => pasadas.includes(i)).slice(0, MAX_ETAPAS);
}

function mensaje(c: CandidatoPos, pos: Posicion, perfil: Perfil, ids: string[], etapas: number[]): string {
  const cl = c.claims!;
  const candidato = {
    nombre: cl.nombre || c.nombre,
    titular: cl.titular,
    ciudad: cl.ciudad,
    enlaces: cl.enlaces ?? [],
    experiencias: cl.experiencias.map((e) => ({ empresa: e.empresa, puesto: e.puesto, inicio: e.inicio, fin: e.fin ?? "present" })),
    formacion: cl.formacion,
  };
  const lineas = ids.map((id) => {
    const ch = perfil.checks[id];
    return {
      id,
      claim: ch.label,
      cv_says: ch.claimed,
      critical: ch.critical ?? null,
      our_data: { status: ch.status, found: ch.found, how: ch.method, sources: ch.sources.map((s) => `${s.name}: ${s.detail}`) },
    };
  });
  return [
    `Position: ${pos.titulo}. Recruiter's focus: ${pos.enfoque ?? "(none)"}`,
    `<candidate>\n${JSON.stringify(candidato, null, 2)}\n</candidate>`,
    `<claims_to_check>\n${JSON.stringify(lineas, null, 2)}\n</claims_to_check>`,
    `<colleagues_wanted>\n${JSON.stringify(
      etapas.map((i) => ({ etapa: i, empresa: cl.experiencias[i].empresa, desde: cl.experiencias[i].inicio, hasta: cl.experiencias[i].fin })),
      null,
      2,
    )}\n</colleagues_wanted>`,
    REGLAS_SESION,
    "Check them and finish with the JSON object.",
  ].join("\n\n");
}

/**
 * How many verification sessions may run at once. Nova rate-limits its API (429) and each session makes
 * dozens of calls, so more CVs than this wait in a queue (estado "en_cola") and start as others finish.
 */
export const MAX_SESIONES = Math.max(1, Number(process.env.AGENTE_PARALELO) || 3);

/** Verification sessions still running across these positions (but this candidate), for the queue. */
export function sesionesEnCurso(posiciones: Posicion[], salvo?: string): number {
  return posiciones
    .flatMap((p) => p.candidatos)
    .filter((x) => x.id !== salvo && x.agente?.estado === "corriendo" && x.agente.sesion && !pasado(x.agente.creado, MAX_MINUTOS_AGENTE)).length;
}

/**
 * Starts a session for this CV, or queues it when `enCurso` sessions already fill the slots. Returns the
 * state to keep on the candidate.
 */
export async function iniciarAgente(c: CandidatoPos, pos: Posicion, perfil: Perfil, enCurso = 0): Promise<EstadoAgente> {
  const guardado = agenteGuardado(c);
  if (guardado) return guardado;
  const creado = new Date().toISOString();
  const lineas = lineasParaAgente(perfil);
  const etapas = etapasParaColegas(c, perfil, lineas);
  if (soloGuardado() || !hayAgente()) return { sesion: null, estado: "listo", lineas: [], etapas: [], resultados: [], colegas: [], creado, terminado: creado };
  if (!lineas.length && !etapas.length) return { sesion: null, estado: "listo", lineas, etapas, resultados: [], colegas: [], creado, terminado: creado };
  if (enCurso >= MAX_SESIONES) return { sesion: null, estado: "en_cola", lineas, etapas, creado, huella: huellaCv(c) };
  const sesion = await client().beta.sessions.create({
    agent: AGENTE_ID!,
    environment_id: AGENTE_ENV_ID!,
    ...(VAULT ? { vault_ids: [VAULT] } : {}),
    title: `Verify ${c.claims?.nombre || c.nombre} · ${pos.titulo}`,
    metadata: { posicion: pos.id, candidato: c.id },
  });
  await client().beta.sessions.events.send(sesion.id, {
    events: [{ type: "user.message", content: [{ type: "text", text: mensaje(c, pos, perfil, lineas, etapas) }] }],
  });
  return { sesion: sesion.id, estado: "corriendo", lineas, etapas, creado, huella: huellaCv(c) };
}

/** The JSON object at the end of the agent's last message, validated; null if there isn't one. */
function jsonDe(texto: string): unknown {
  const bloques = [...texto.matchAll(/```(?:json)?\s*([\s\S]*?)```/g)].map((m) => m[1]);
  const bloque = bloques.at(-1) ?? texto.slice(texto.indexOf("{"), texto.lastIndexOf("}") + 1);
  try {
    return JSON.parse(bloque);
  } catch {
    return null;
  }
}

export function leerRespuesta(texto: string, ids: string[]): ResultadoLinea[] | null {
  return leerTodo(texto, ids, [])?.resultados ?? null;
}

/** Verdicts and colleagues from the agent's last message; only the claim ids and stages it was asked about. */
export function leerTodo(texto: string, ids: string[], etapas: number[]): { resultados: ResultadoLinea[]; colegas: Colega[] } | null {
  const r = RespuestaSchema.safeParse(jsonDe(texto));
  if (!r.success) return null;
  const validos = new Set(ids);
  const ym = (s: string | null | undefined) => (s && /^\d{4}-\d{2}$/.test(s.trim()) ? s.trim() : null);
  const colegas: Colega[] = (r.data.colegas ?? [])
    .filter((x) => etapas.includes(x.etapa) && x.nombre.trim())
    .map((x) => ({
      etapa: x.etapa,
      nombre: x.nombre.trim(),
      nova_id: x.nova_id == null ? null : String(x.nova_id),
      rol_en_empresa: x.rol_en_empresa ?? null,
      desde: ym(x.desde),
      hasta: ym(x.hasta),
      rol_actual: x.rol_actual ?? null,
      empresa_actual: x.empresa_actual ?? null,
    }));
  const resultados = r.data.lineas
    .filter((l) => validos.has(l.id))
    .map((l) => ({
      id: l.id,
      status: l.status,
      found: l.found ?? null,
      confidence: Math.min(100, Math.max(0, Math.round(l.confidence ?? 0))),
      method: l.method ?? [],
      sources: l.sources ?? [],
    }));
  return { resultados, colegas };
}

type Lectura = ({ estado: "corriendo" } | { estado: "error"; error: string } | { estado: "listo"; texto: string; anteriores: string[] }) & {
  /** Everything the session did so far, for the per-claim progress (agente-progreso.ts). */
  eventos?: EventoAgente[];
};

const textoDe = (content: unknown): string =>
  Array.isArray(content) ? content.map((b) => (b && typeof b === "object" && "text" in b ? String((b as { text: unknown }).text) : "")).join("") : "";

/** The session's events, reduced to what the progress and the final answer need. */
async function leerEventos(id: string): Promise<{ eventos: EventoAgente[]; fin: string | null }> {
  const eventos: EventoAgente[] = [];
  let fin: string | null = null;
  for await (const ev of client().beta.sessions.events.list(id)) {
    const base = { id: ev.id, type: ev.type, processed_at: "processed_at" in ev ? (ev.processed_at as string) : undefined };
    if (ev.type === "agent.message") eventos.push({ ...base, text: textoDe(ev.content) });
    else if (ev.type === "agent.tool_use" || ev.type === "agent.mcp_tool_use") eventos.push({ ...base, name: ev.name, input: ev.input });
    else if (ev.type === "agent.tool_result") eventos.push({ ...base, respuestaA: ev.tool_use_id, is_error: !!ev.is_error, text: textoDe(ev.content).slice(0, 300) });
    else if (ev.type === "agent.mcp_tool_result") eventos.push({ ...base, respuestaA: ev.mcp_tool_use_id, is_error: !!ev.is_error, text: textoDe(ev.content).slice(0, 300) });
    else if (ev.type === "session.error") eventos.push({ ...base, text: JSON.stringify(ev.error).slice(0, 300) });
    else if (ev.type === "session.status_idle") fin = ev.stop_reason.type;
  }
  return { eventos, fin };
}

/** How a session is going: still working, failed, or done with its last message. */
async function leerSesion(id: string): Promise<Lectura> {
  const sesion = await client().beta.sessions.retrieve(id);
  // Always read what it did so far: the profile shows it claim by claim while it works.
  const { eventos, fin } = await leerEventos(id);
  if (sesion.status === "running" || sesion.status === "rescheduling") return { estado: "corriendo", eventos };
  if (sesion.status === "terminated") return { estado: "error", error: "The agent's session ended unexpectedly.", eventos };
  // Idle: how the last turn ended and the agent's last message.
  if (!fin) return { estado: "corriendo", eventos }; // idle before it started: still waiting
  if (fin !== "end_turn") return { estado: "error", error: `The agent stopped (${fin}).`, eventos };
  const mensajes = eventos.filter((e) => e.type === "agent.message").map((e) => e.text ?? "");
  const texto = mensajes.pop();
  // Older messages too, newest first: the JSON sometimes comes just before a closing sentence.
  return texto ? { estado: "listo", texto, anteriores: mensajes.reverse(), eventos } : { estado: "error", error: "The agent didn't answer.", eventos };
}

/** A session still running after this long is given up on (Plan B if there is one). */
export const MAX_MINUTOS_AGENTE = 15;

const pasado = (desde: string, minutos: number, ahora = Date.now()) => ahora - new Date(desde).getTime() > minutos * 60_000;

/** Reads how a running session is going and returns the updated state. */
export async function consultarAgente(e: EstadoAgente): Promise<EstadoAgente> {
  if (e.estado !== "corriendo" || !e.sesion) return e;
  const leida = await leerSesion(e.sesion);
  const l: Lectura =
    leida.estado === "corriendo" && pasado(e.creado, MAX_MINUTOS_AGENTE)
      ? { estado: "error", error: `The agent took more than ${MAX_MINUTOS_AGENTE} minutes.`, eventos: leida.eventos }
      : leida;
  const progreso = l.eventos ? progresoDe(l.eventos, e.lineas) : e.progreso;
  if (l.estado === "corriendo") return { ...e, progreso };
  // When the session really ended (its last event), not when we happened to look: nobody may have been reading.
  const terminado = l.eventos?.findLast((x) => x.processed_at)?.processed_at ?? new Date().toISOString();
  // Plan B: a failed session falls back on the saved run of this CV, when there is one (and says why).
  const plB = e.huella ? guardados[e.huella] : undefined;
  const planB = (motivo: string): EstadoAgente => ({
    ...plB!.agente,
    sesion: e.sesion,
    estado: "listo",
    huella: e.huella,
    guardado: true,
    motivoGuardado: motivo,
    progreso,
    creado: e.creado,
    terminado,
  });
  if (l.estado === "error") return plB ? planB(l.error) : { ...e, estado: "error", error: l.error, terminado, progreso };
  const todo = [l.texto, ...l.anteriores].map((t) => leerTodo(t, e.lineas, e.etapas ?? [])).find((x) => x !== null) ?? null;
  if (!todo) return plB ? planB("The agent's answer couldn't be read.") : { ...e, estado: "error", error: "The agent's answer couldn't be read.", terminado, progreso };
  return { ...e, estado: "listo", ...todo, terminado, progreso };
}

/** Lays the agent's verdicts over the profile. A verdict without evidence doesn't count. */
export function aplicarAgente(perfil: Perfil, e: EstadoAgente | null | undefined): Perfil {
  if (!e?.resultados?.length) return perfil;
  const checks = { ...perfil.checks };
  for (const r of e.resultados) {
    const prev: Check | undefined = checks[r.id];
    if (!prev || r.status === "unverified" || !r.sources.length) continue;
    const nombres = new Set(r.sources.map((s) => s.name));
    // A referee who spoke to it already decided it (lib/referentes.ts): the agent adds its sources, it doesn't overrule.
    if (prev.status !== "unverified" && prev.sources.some((s) => s.kind === "Reference")) {
      checks[r.id] = { ...prev, sources: [...prev.sources, ...r.sources.filter((s) => !prev.sources.some((x) => x.name === s.name))] };
      continue;
    }
    checks[r.id] = {
      ...prev,
      status: r.status,
      found: r.found ?? prev.found,
      confidence: r.confidence,
      method: ["Checked by the verification agent on the web and in Nova Recruiter.", ...r.method],
      sources: [...r.sources, ...prev.sources.filter((s) => !nombres.has(s.name))],
      question:
        r.status === "verified"
          ? undefined
          : (prev.question ?? (r.found ? `We found: ${r.found} What explains the difference with your CV?` : undefined)),
    };
  }
  return { ...perfil, checks };
}

// —— after the recruiter approves the messages: their email addresses (flujo_verificacion.md, step 7) ——
// A second agent, the only one allowed to reveal contacts in Nova (it spends credits), and only for the
// people the recruiter approved. Whatever it can't find is guessed from the usual pattern, marked as such.

/** Nova tools of the contacts agent: find the person, read the profile, reveal the email. Nothing that sends. */
export const NOVA_CONTACTOS = ["search_create", "search_execute", "search_get", "search_results", "profile_get", "profile_details", "contact_reveal", "contact_reveal_status"];

export const SYSTEM_CONTACTOS = `You find work email addresses of people a recruiter has approved contacting, to ask them for a reference.

For each person:
1. If you get a nova_id, use it. Otherwise find them in Nova Recruiter by name and company and make sure it's the same person (company and dates match).
2. Reveal their contact with contact_reveal (check contact_reveal_status if it is not immediate). Use the email it gives.
3. If Nova has none, look on the web for their address or the company's email pattern (e.g. name.surname@company.com) and say which.
4. When you found them in Nova, read their languages (profile_details, detail "languages") and report the one they are most proficient in (native first) as "idioma", a two-letter code such as "es" or "en". If Nova doesn't say, leave it null.

Rules:
- Only the people you receive. Never reveal anyone else, never send messages or start campaigns.
- Don't invent addresses: if you only know the pattern, say so in "fuente".
- Don't ask questions: nobody will answer. Do what you can and finish.

Finish with one message that is only a JSON object, no other text:
{"emails":[{"id":"<id you received>","email":"<address or null>","fuente":"nova|web|patron","nota":"<how you got it, one sentence, English>","idioma":"<two-letter code or null>"}]}`;

export interface EmailContacto {
  direccion: string | null;
  fuente: "nova" | "web" | "deducido" | "manual";
  nota: string;
  /** Their main language, from their Nova profile, when the agent found it. */
  idioma?: string | null;
}

export interface EstadoEmails {
  sesion: string | null;
  estado: "corriendo" | "listo" | "error";
  /** Contact ids (ContactoRef.id) sent to the agent. */
  ids: string[];
  resultados?: Record<string, EmailContacto>;
  error?: string;
  creado: string;
  terminado?: string;
}

const AGENTE_CONTACTOS_ID = process.env.AGENTE_CONTACTOS_ID;
export const hayAgenteContactos = () => Boolean(process.env.ANTHROPIC_API_KEY && AGENTE_CONTACTOS_ID && AGENTE_ENV_ID && VAULT);

const sinAcentos = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** name.surname@company.com, from the name and the company: a guess, and labelled as one. */
export function deducirEmail(nombre: string, empresa: string): EmailContacto {
  const partes = sinAcentos(nombre).replace(/[^a-z\s-]/g, "").split(/\s+/).filter(Boolean);
  const dominio = sinAcentos(empresa)
    .replace(/\b(s\.?l\.?u?|s\.?a\.?|inc|ltd|llc|gmbh|group|grupo)\b\.?/g, "")
    .replace(/[^a-z0-9]/g, "");
  if (!partes.length || !dominio) return { direccion: null, fuente: "deducido", nota: "No address found and not enough to guess one." };
  const local = partes.length > 1 ? `${partes[0]}.${partes[partes.length - 1]}` : partes[0];
  return { direccion: `${local}@${dominio}.com`, fuente: "deducido", nota: "Guessed from the usual name.surname@company pattern; not confirmed." };
}

export interface PersonaEmail {
  id: string;
  nombre: string;
  empresa: string;
  rol_actual: string;
  nova_id: string | null;
}

export async function iniciarBusquedaEmails(personas: PersonaEmail[], titulo: string): Promise<EstadoEmails> {
  const creado = new Date().toISOString();
  const ids = personas.map((p) => p.id);
  const sesion = await client().beta.sessions.create({
    agent: AGENTE_CONTACTOS_ID!,
    environment_id: AGENTE_ENV_ID!,
    vault_ids: [VAULT!],
    title: titulo,
  });
  await client().beta.sessions.events.send(sesion.id, {
    events: [
      {
        type: "user.message",
        content: [{ type: "text", text: `<people>\n${JSON.stringify(personas, null, 2)}\n</people>\n\nFind their email addresses and finish with the JSON object.` }],
      },
    ],
  });
  return { sesion: sesion.id, estado: "corriendo", ids, creado };
}

const EmailsSchema = z.object({
  emails: z.array(z.object({ id: z.string(), email: z.string().nullable().optional(), fuente: z.string().optional(), nota: z.string().optional(), idioma: z.string().nullable().optional() })),
});

/** The addresses in the contacts agent's answer; only for the ids it was given, and only well-formed ones. */
export function leerEmails(texto: string, ids: string[]): Record<string, EmailContacto> | null {
  const r = EmailsSchema.safeParse(jsonDe(texto));
  if (!r.success) return null;
  const out: Record<string, EmailContacto> = {};
  for (const x of r.data.emails) {
    if (!ids.includes(x.id)) continue;
    const direccion = x.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x.email.trim()) ? x.email.trim().toLowerCase() : null;
    if (!direccion) continue;
    const fuente = x.fuente === "nova" ? "nova" : x.fuente === "web" ? "web" : "deducido";
    out[x.id] = { direccion, fuente, nota: x.nota ?? "", idioma: x.idioma ?? null };
  }
  return out;
}

export async function consultarBusquedaEmails(e: EstadoEmails): Promise<EstadoEmails> {
  if (e.estado !== "corriendo" || !e.sesion) return e;
  // A lookup that never ends would leave its referees waiting for an address forever: give up, they get a guess.
  const l: Lectura = pasado(e.creado, MAX_MINUTOS_AGENTE)
    ? { estado: "error", error: `The contacts agent took more than ${MAX_MINUTOS_AGENTE} minutes.` }
    : await leerSesion(e.sesion);
  if (l.estado === "corriendo") return e;
  const terminado = new Date().toISOString();
  if (l.estado === "error") return { ...e, estado: "error", error: l.error, terminado };
  const resultados = leerEmails(l.texto, e.ids);
  if (!resultados) return { ...e, estado: "error", error: "The contacts agent's answer couldn't be read.", terminado };
  return { ...e, estado: "listo", resultados, terminado };
}

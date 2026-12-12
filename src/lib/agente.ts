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
- Nova Recruiter (MCP): find the candidate's public profile (search by name, current company and city; check you have the right person) and compare companies, titles and dates. Profiles rarely have job descriptions.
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
- Don't ask questions: nobody will answer. Do what you can and finish.

Finish with one message that is only a JSON object, no other text:
{"lineas":[{"id":"<claim id>","status":"verified|partial|false|unverified","found":"<what you found, one sentence, English>","confidence":0-100,"method":["<step>", "..."],"sources":[{"kind":"Public profile|Web page|Public registry|Press","name":"<site or page title>","detail":"<URL — short quote>"}]}]}
Include every claim id you received, in English.`;

export interface ResultadoLinea {
  id: string;
  status: Status;
  found: string | null;
  confidence: number;
  method: string[];
  sources: Source[];
}

export interface EstadoAgente {
  sesion: string | null;
  estado: "corriendo" | "listo" | "error";
  /** Claim ids sent to the agent. */
  lineas: string[];
  resultados?: ResultadoLinea[];
  error?: string;
  creado: string;
  terminado?: string;
}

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
});

const AGENTE_ID = process.env.AGENTE_ID;
const AGENTE_ENV_ID = process.env.AGENTE_ENV_ID;
const VAULT = process.env.NOVA_VAULT_ID;

export const hayAgente = () => Boolean(process.env.ANTHROPIC_API_KEY && AGENTE_ID && AGENTE_ENV_ID);

let cliente: Anthropic | null = null;
const client = () => (cliente ??= new Anthropic());

const MAX_LINEAS = 12;

/** What goes to the agent: claims not settled (critical ones first), plus critical ones only doubtful. */
export function lineasParaAgente(perfil: Pick<Perfil, "checks" | "checkOrder">): string[] {
  return perfil.checkOrder
    .filter((id) => !id.startsWith("pub-"))
    .filter((id) => {
      const ch = perfil.checks[id];
      return ch.status === "unverified" || (ch.status === "partial" && !!ch.critical);
    })
    .sort((a, b) => Number(!!perfil.checks[b].critical) - Number(!!perfil.checks[a].critical))
    .slice(0, MAX_LINEAS);
}

function mensaje(c: CandidatoPos, pos: Posicion, perfil: Perfil, ids: string[]): string {
  const cl = c.claims!;
  const candidato = {
    nombre: cl.nombre || c.nombre,
    titular: cl.titular,
    ciudad: cl.ciudad,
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
    "Check them and finish with the JSON object.",
  ].join("\n\n");
}

/** Starts a session for this CV. Returns the state to keep on the candidate. */
export async function iniciarAgente(c: CandidatoPos, pos: Posicion, perfil: Perfil): Promise<EstadoAgente> {
  const creado = new Date().toISOString();
  const lineas = lineasParaAgente(perfil);
  if (!lineas.length) return { sesion: null, estado: "listo", lineas, resultados: [], creado, terminado: creado };
  const sesion = await client().beta.sessions.create({
    agent: AGENTE_ID!,
    environment_id: AGENTE_ENV_ID!,
    ...(VAULT ? { vault_ids: [VAULT] } : {}),
    title: `Verify ${c.claims?.nombre || c.nombre} · ${pos.titulo}`,
    metadata: { posicion: pos.id, candidato: c.id },
  });
  await client().beta.sessions.events.send(sesion.id, {
    events: [{ type: "user.message", content: [{ type: "text", text: mensaje(c, pos, perfil, lineas) }] }],
  });
  return { sesion: sesion.id, estado: "corriendo", lineas, creado };
}

/** The JSON object at the end of the agent's last message, validated; null if there isn't one. */
export function leerRespuesta(texto: string, ids: string[]): ResultadoLinea[] | null {
  const bloque = /```(?:json)?\s*([\s\S]*?)```/.exec(texto)?.[1] ?? texto.slice(texto.indexOf("{"), texto.lastIndexOf("}") + 1);
  let datos: unknown;
  try {
    datos = JSON.parse(bloque);
  } catch {
    return null;
  }
  const r = RespuestaSchema.safeParse(datos);
  if (!r.success) return null;
  const validos = new Set(ids);
  return r.data.lineas
    .filter((l) => validos.has(l.id))
    .map((l) => ({
      id: l.id,
      status: l.status,
      found: l.found ?? null,
      confidence: Math.min(100, Math.max(0, Math.round(l.confidence ?? 0))),
      method: l.method ?? [],
      sources: l.sources ?? [],
    }));
}

/** Reads how a running session is going and returns the updated state. */
export async function consultarAgente(e: EstadoAgente): Promise<EstadoAgente> {
  if (e.estado !== "corriendo" || !e.sesion) return e;
  const sesion = await client().beta.sessions.retrieve(e.sesion);
  if (sesion.status === "running" || sesion.status === "rescheduling") return e;
  const terminado = new Date().toISOString();
  if (sesion.status === "terminated") return { ...e, estado: "error", error: "The agent's session ended unexpectedly.", terminado };

  // Idle: find how the last turn ended and the agent's last message.
  let ultimoMensaje: string | null = null;
  let fin: string | null = null;
  for await (const ev of client().beta.sessions.events.list(e.sesion)) {
    if (ev.type === "agent.message") ultimoMensaje = ev.content.map((b) => ("text" in b ? b.text : "")).join("");
    if (ev.type === "session.status_idle") fin = ev.stop_reason.type;
  }
  if (!fin) return e; // idle before it started: still waiting
  if (fin !== "end_turn") return { ...e, estado: "error", error: `The agent stopped (${fin}).`, terminado };
  const resultados = ultimoMensaje ? leerRespuesta(ultimoMensaje, e.lineas) : null;
  if (!resultados) return { ...e, estado: "error", error: "The agent's answer couldn't be read.", terminado };
  return { ...e, estado: "listo", resultados, terminado };
}

/** Lays the agent's verdicts over the profile. A verdict without evidence doesn't count. */
export function aplicarAgente(perfil: Perfil, e: EstadoAgente | null | undefined): Perfil {
  if (!e?.resultados?.length) return perfil;
  const checks = { ...perfil.checks };
  for (const r of e.resultados) {
    const prev: Check | undefined = checks[r.id];
    if (!prev || r.status === "unverified" || !r.sources.length) continue;
    const nombres = new Set(r.sources.map((s) => s.name));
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

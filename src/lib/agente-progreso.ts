// What the verification agent is doing, claim by claim, read from its session's events while it runs:
// the agent announces each claim it starts ("CHECKING e2-co, e2-dates: …") and finishes ("DONE e2-co:
// false — …"), and every web search, page and Nova call in between is laid on the claims it announced.
// Pure: lib/agente.ts reads the events and keeps the result on the candidate (EstadoAgente.progreso).
import type { Status } from "@/app/candidate-profile/data";

/** One session event, reduced to what the progress needs. */
export interface EventoAgente {
  id?: string;
  type: string;
  processed_at?: string;
  /** Tool name (agent.tool_use, agent.mcp_tool_use). */
  name?: string;
  input?: Record<string, unknown>;
  /** Text of an agent.message, or of a tool result. */
  text?: string;
  /** For results: the tool call they answer, and whether it failed. */
  respuestaA?: string;
  is_error?: boolean;
}

export interface PasoAgente {
  en: string;
  tipo: "nova" | "web" | "pagina" | "nota" | "error";
  texto: string;
  /** False once its result came back as an error. */
  ok?: boolean;
  /** Why it failed, in a few words ("timed out", "Nova server error"…). */
  motivo?: string;
  /** The tool call's event id, to mark it when its result arrives. */
  id?: string;
}

export interface ProgresoLinea {
  estado: "esperando" | "revisando" | "hecha";
  pasos: PasoAgente[];
  /** The agent's own one-line summary when it finished the claim. */
  nota?: string;
  veredicto?: Status;
}

export interface ProgresoAgente {
  lineas: Record<string, ProgresoLinea>;
  /** Everything, newest last (capped): also what happened before the first claim was announced. */
  actividad: PasoAgente[];
  /** Claims being checked right now. */
  actual: string[];
  llamadas: number;
  errores: number;
  /** Times Nova answered "too many requests". */
  limitado: number;
  actualizado: string;
}

const MAX_PASOS_LINEA = 25;
const MAX_ACTIVIDAD = 60;

const corto = (s: unknown, n = 90) => {
  const t = String(s ?? "").replace(/\s+/g, " ").trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};

const NOVA: Record<string, string> = {
  profile_get: "read a Nova profile",
  profile_details: "read the history on a Nova profile",
  search_create: "set up a Nova search",
  search_execute: "ran a Nova search",
  search_get: "checked a Nova search",
  search_results: "read Nova search results",
  search_list: "listed Nova searches",
  company_profile_get: "read a company profile in Nova",
  taxonomy_get: "looked up Nova's job taxonomy",
  agent_search_criteria: "built Nova search criteria",
};

/** A tool call, in words a recruiter reads. */
export function describirLlamada(ev: EventoAgente): Pick<PasoAgente, "tipo" | "texto"> {
  const i = ev.input ?? {};
  if (ev.type === "agent.mcp_tool_use") {
    const que = NOVA[ev.name ?? ""] ?? `used Nova (${ev.name})`;
    const detalle = i.profile_id ?? i.id ?? i.query ?? i.name ?? i.detail ?? i.search_id;
    const extra = ev.name === "profile_details" && i.detail ? ` (${corto(i.detail, 30)})` : "";
    return { tipo: "nova", texto: `Nova: ${que}${detalle ? ` · ${corto(detalle, 60)}` : ""}${extra}` };
  }
  if (ev.name === "web_search") return { tipo: "web", texto: `Searched the web: "${corto(i.query, 80)}"` };
  if (ev.name === "web_fetch") return { tipo: "pagina", texto: `Opened ${corto(i.url, 90)}` };
  return { tipo: "web", texto: `Used ${ev.name ?? "a tool"}` };
}

const ANUNCIO = /^\s*(?:\*\*)?(CHECKING|DONE)(?:\*\*)?\s+([A-Za-z0-9_\-, ]+?)\s*:\s*(.*)$/gim;
const VEREDICTO = /^[\s*_]*(verified|partial|false|unverified)\b[\s*_]*/i;

/** A failed call's error, in a few words for the recruiter. */
export function motivoError(texto = ""): string {
  if (/\b429\b|rate.?limit|too many requests/i.test(texto)) return "too many requests";
  if (/time(d)?.?out|timeout/i.test(texto)) return "timed out";
  if (/\b5\d\d\b|internal server error/i.test(texto)) return "Nova server error";
  if (/\b40[13]\b|unauthori[sz]ed|forbidden/i.test(texto)) return "not allowed";
  if (/\b404\b|not found/i.test(texto)) return "not found";
  return "error";
}

export function progresoDe(eventos: EventoAgente[], ids: string[], ahora = new Date().toISOString()): ProgresoAgente {
  const validos = new Set(ids);
  const lineas: Record<string, ProgresoLinea> = Object.fromEntries(ids.map((id) => [id, { estado: "esperando", pasos: [] }]));
  const actividad: PasoAgente[] = [];
  const porLlamada = new Map<string, PasoAgente[]>();
  let actual: string[] = [];
  let llamadas = 0;
  let errores = 0;
  let limitado = 0;

  const anotar = (paso: PasoAgente, en: string[]) => {
    actividad.push(paso);
    for (const id of en) lineas[id]?.pasos.push(paso);
  };

  for (const ev of eventos) {
    const en = ev.processed_at ?? ahora;
    if (ev.type === "agent.message" && ev.text) {
      for (const m of ev.text.matchAll(ANUNCIO)) {
        const tocadas = m[2].split(/[,\s]+/).filter((x) => validos.has(x));
        if (!tocadas.length) continue;
        const resto = m[3].trim();
        if (m[1].toUpperCase() === "CHECKING") {
          actual = tocadas;
          for (const id of tocadas) if (lineas[id].estado !== "hecha") lineas[id].estado = "revisando";
          anotar({ en, tipo: "nota", texto: resto ? `Started: ${corto(resto, 140)}` : "Started on it." }, tocadas);
        } else {
          const v = VEREDICTO.exec(resto)?.[1]?.toLowerCase() as Status | undefined;
          const nota = resto.replace(VEREDICTO, "").replace(/^[\s*—–:.,;-]+/, "").trim();
          for (const id of tocadas) {
            lineas[id].estado = "hecha";
            if (v) lineas[id].veredicto = v;
            if (nota) lineas[id].nota = corto(nota, 200);
          }
          anotar({ en, tipo: "nota", texto: `Finished${v ? `: ${v}` : ""}${nota ? ` — ${corto(nota, 140)}` : ""}` }, tocadas);
          actual = actual.filter((x) => !tocadas.includes(x));
        }
      }
    } else if (ev.type === "agent.tool_use" || ev.type === "agent.mcp_tool_use") {
      llamadas++;
      const paso: PasoAgente = { en, ...describirLlamada(ev), id: ev.id };
      if (ev.id) porLlamada.set(ev.id, [paso]);
      anotar(paso, actual);
    } else if ((ev.type === "agent.tool_result" || ev.type === "agent.mcp_tool_result") && ev.is_error) {
      errores++;
      const pasos = (ev.respuestaA && porLlamada.get(ev.respuestaA)) || [];
      const motivo = motivoError(ev.text);
      for (const p of pasos) {
        p.ok = false;
        p.motivo = motivo;
      }
      if (/\b429\b|rate.?limit|too many requests/i.test(ev.text ?? "")) {
        limitado++;
        anotar({ en, tipo: "error", texto: "Nova said too many requests; the agent waits and retries." }, actual);
      }
    } else if (ev.type === "session.error") {
      errores++;
      anotar({ en, tipo: "error", texto: `Session error: ${corto(ev.text, 120)}` }, actual);
    }
  }

  for (const l of Object.values(lineas)) if (l.pasos.length > MAX_PASOS_LINEA) l.pasos = l.pasos.slice(-MAX_PASOS_LINEA);
  // Not kept: the ids, only useful while matching results to calls.
  const sinId = (p: PasoAgente) => ({ en: p.en, tipo: p.tipo, texto: p.texto, ...(p.ok === false ? { ok: false, motivo: p.motivo } : {}) });
  return {
    lineas: Object.fromEntries(Object.entries(lineas).map(([id, l]) => [id, { ...l, pasos: l.pasos.map(sinId) }])),
    actividad: actividad.slice(-MAX_ACTIVIDAD).map(sinId),
    actual,
    llamadas,
    errores,
    limitado,
    actualizado: ahora,
  };
}

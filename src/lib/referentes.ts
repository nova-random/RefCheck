// Reference check (see linea_base.md, «Contacto con referentes»): the recruiter presses a button, we
// pick at most 3 claims we couldn't confirm with data, ask the 2 closest ex-colleagues of that period
// (never anyone at the candidate's current company, at most 2 questions each), and each reply is
// classified with the referee's own words quoted. All of it is deterministic except reading free text,
// which goes to Claude when there is a key (lib/claude.ts) and to simple rules when there isn't.
// In the demo nobody is really written to: the replies are simulated from the companies' HR records,
// or typed by someone in the room.
import type { Check, Perfil, Status } from "@/app/candidate-profile/data";
import { aMeses, rangoPuesto } from "./checks";
import { buscarEmpresa, historialPorPersona, normalizar } from "./data";
import type { CandidatoPos } from "./positions";
import { empleadoEn, periodoPara, type FeedbackCompanero, type LogroRegistrado } from "./registros";
import type { CvClaims, Referente } from "./types";

export type Clasificacion = "confirma" | "matiza" | "contradice" | "no_sabe";
export type TipoObjetivo = "co" | "role" | "dates" | "logro";

export interface PreguntaRef {
  /** The profile check it is about, e.g. "e2-dates" or "logro-0". */
  checkId: string;
  tipo: TipoObjetivo;
  etapa: number;
  /** What the CV claims, for the classifier (never shown to the referee). */
  afirmacion: string;
  texto: string;
  respuesta?: { clasificacion: Clasificacion; cita: string };
}

export interface ContactoRef {
  id: string;
  referente: Referente;
  /** The company where they overlapped with the candidate. */
  empresa: string;
  asunto: string;
  cuerpo: string;
  preguntas: PreguntaRef[];
  enviado: string;
  /** A draft waits for the recruiter: nothing is sent until they approve it. */
  estado: "borrador" | "enviado" | "respondido";
  /** "testigo": the referee answered themselves, by chat or voice, through the link in the email (lib/testigo.ts). */
  respuesta?: { texto: string; origen: "simulada" | "manual" | "testigo"; en: string };
  /** The referee's own link to answer by chat or voice (/witness/<signed token>), set on approval. */
  enlace?: string;
  /** The referee's email address, looked up after approval (Nova contact_reveal, the web, or deduced). */
  email?: { direccion: string | null; fuente: "nova" | "web" | "deducido" | "manual"; nota: string; idioma?: string | null };
  /** Delivery of the approved message (lib/correo.ts). Once "enviado", it is never sent again. */
  envio?: EnvioRef;
  /** The last phone call to the referee, made by the voice agent when we have their number (lib/llamada.ts). */
  llamada?: LlamadaRef;
}

export interface LlamadaRef {
  /** "llamando": ringing or talking. "sin_respuesta": nobody picked up, voicemail, or they said nothing. */
  estado: "llamando" | "terminada" | "sin_respuesta" | "fallida";
  /** The number called, hidden but for the prefix and the last three digits ("+34 ··· ··· 366"). */
  a: string;
  en: string;
  /** ElevenLabs conversation id, to read how the call went. */
  conversacion?: string;
  /** Why it failed or why nobody answered, in words for the recruiter. */
  motivo?: string;
  /** Length of the call, in seconds. */
  segundos?: number;
}

export interface EnvioRef {
  estado: "esperando_email" | "en_bandeja" | "enviado" | "fallido";
  /** Who it went (or would go) to: the referee's address, or the redirect address in the demo. */
  a?: string;
  en?: string;
  id_proveedor?: string;
  /** Why it failed, or why it stayed in the outbox. */
  error?: string;
  /** Delivery attempts so far (lib/correo.ts retries a failed one a few times, then waits for the recruiter). */
  intentos?: number;
}

export const MAX_AFIRMACIONES = 3;
export const REFERENTES_POR_AFIRMACION = 2;
export const PREGUNTAS_POR_REFERENTE = 2;

const HOY = "2026-12";
const nombreCorto = (n: string) => n.split(/\s+/)[0];

// —— what really happened in a stage, from the companies' HR records or the network history ——

export interface Verdad {
  puesto: string | null;
  inicio: string | null;
  fin: string | null;
  logros: LogroRegistrado[];
  feedback: FeedbackCompanero[];
  fuente: "registro" | "historial" | null;
}

export function verdadDe(claims: CvClaims, personaId: string | null, i: number): Verdad {
  const x = claims.experiencias[i];
  const vacia: Verdad = { puesto: null, inicio: null, fin: null, logros: [], feedback: [], fuente: null };
  const empresa = x ? buscarEmpresa(x.empresa) : null;
  if (!x || !empresa || !personaId) return vacia;
  const empleado = empleadoEn(empresa.empresa_id, personaId);
  const periodo = empleado ? periodoPara(empleado, x.inicio, x.fin) : null;
  if (empleado && periodo) {
    const desde = Number(periodo.fecha_alta.slice(0, 4));
    const hasta = Number((periodo.fecha_baja ?? HOY).slice(0, 4));
    return {
      puesto: periodo.puesto_oficial,
      inicio: periodo.fecha_alta,
      fin: periodo.fecha_baja,
      logros: (empleado.logros_registrados ?? []).filter((l) => l.anio >= desde && l.anio <= hasta),
      feedback: empleado.feedback_de_companeros ?? [],
      fuente: "registro",
    };
  }
  const ini = aMeses(x.inicio);
  const fin = aMeses(x.fin ?? HOY)!;
  const h = (historialPorPersona.get(personaId) ?? []).find(
    (e) =>
      e.empresa_id === empresa.empresa_id &&
      Math.min(fin, aMeses(e.fin || HOY)!) - Math.max(ini ?? -Infinity, aMeses(e.inicio)!) >= 0,
  );
  if (h) return { ...vacia, puesto: h.puesto, inicio: h.inicio, fin: h.fin || null, fuente: "historial" };
  return vacia;
}

// —— which claims, and who to ask ——

/** The stage an achievement belongs to: the one whose HR record has a matching achievement, by year and words. */
function etapaDeLogro(claims: CvClaims, personaId: string | null, texto: string): number | null {
  const palabras = new Set(normalizar(texto).split(/\s+/).filter((w) => w.length > 3));
  let mejor: { i: number; p: number } | null = null;
  claims.experiencias.forEach((_, i) => {
    for (const l of verdadDe(claims, personaId, i).logros) {
      const p = normalizar(l.descripcion).split(/\s+/).filter((w) => palabras.has(w)).length;
      if (!mejor || p > mejor.p) mejor = { i, p };
    }
  });
  return (mejor as { i: number; p: number } | null)?.i ?? null;
}

interface Objetivo {
  checkId: string;
  tipo: TipoObjetivo;
  etapa: number;
  afirmacion: string;
}

const RANGO: Record<Status, number> = { false: 0, partial: 1, unverified: 2, verified: 3 };

/** Referees we may write to: nobody who works today at the candidate's current company. */
export const MESES_MINIMOS = 6;

/**
 * The colleagues the verification agent found in Nova, as referees, with the same rules as our own data:
 * at least 6 months overlapping with the candidate, not working with them now, the 2 longest overlaps per stage.
 */
export function colegasComoReferentes(c: CandidatoPos): Referente[] {
  const claims = c.claims;
  const colegas = c.agente?.colegas ?? [];
  if (!claims || !colegas.length) return [];
  const actuales = new Set(claims.experiencias.filter((x) => !x.fin).map((x) => normalizar(x.empresa)));
  const yo = normalizar(claims.nombre || c.nombre);
  const hoy = aMeses(HOY)!;
  const ym = (m: number) => `${Math.floor(m / 12)}-${String((m % 12) + 1).padStart(2, "0")}`;
  const porEtapa = new Map<number, { r: Referente; meses: number }[]>();
  for (const x of colegas) {
    const etapa = claims.experiencias[x.etapa];
    if (!etapa?.fin) continue;
    if (normalizar(x.nombre) === yo) continue;
    if (x.empresa_actual && actuales.has(normalizar(x.empresa_actual))) continue;
    // Still at that company, and it is the candidate's current one (an earlier stage there): not contacted either.
    if (!x.hasta && actuales.has(normalizar(etapa.empresa))) continue;
    const desde = Math.max(aMeses(etapa.inicio) ?? -Infinity, aMeses(x.desde) ?? -Infinity);
    const hasta = Math.min(aMeses(etapa.fin) ?? hoy, aMeses(x.hasta) ?? hoy);
    if (!Number.isFinite(desde)) continue;
    const meses = hasta - desde + 1;
    if (meses < MESES_MINIMOS) continue;
    const id = x.nova_id ?? normalizar(x.nombre).replace(/\s+/g, "-");
    const r: Referente = {
      persona_id: `nova:${id}`,
      nombre: x.nombre,
      rol_actual: [x.rol_actual, x.empresa_actual].filter(Boolean).join(" at ") || "Former colleague",
      empresa: etapa.empresa,
      coincidencia: `${ym(desde)} – ${ym(hasta)}`,
      via: "sin_camino",
      detalle_via: `Found in Nova Recruiter${x.rol_en_empresa ? ` (${x.rol_en_empresa} at ${etapa.empresa})` : ""}`,
      etapa: x.etapa,
    };
    porEtapa.set(x.etapa, [...(porEtapa.get(x.etapa) ?? []), { r, meses }]);
  }
  return [...porEtapa.values()].flatMap((l) =>
    l
      .sort((a, b) => b.meses - a.meses)
      .slice(0, REFERENTES_POR_AFIRMACION)
      .map((x) => x.r),
  );
}

function contactables(c: CandidatoPos): Referente[] {
  const actuales = new Set(c.claims!.experiencias.filter((x) => !x.fin).map((x) => normalizar(x.empresa)));
  const propios = (c.resultado?.referentes ?? []).filter(
    (r) => !(historialPorPersona.get(r.persona_id) ?? []).some((e) => !e.fin && actuales.has(normalizar(e.empresa))),
  );
  // Our own data first (it has a path to them); then whoever the agent found that we don't already have.
  const ya = new Set(propios.map((r) => `${r.etapa}|${normalizar(r.nombre)}`));
  return [...propios, ...colegasComoReferentes(c).filter((r) => !ya.has(`${r.etapa}|${normalizar(r.nombre)}`))];
}

/** At most 3 claims not confirmed by data, at past stages (the current one is checked with data only) with someone to ask. */
export function elegirObjetivos(c: CandidatoPos, perfil: Perfil): Objetivo[] {
  const claims = c.claims!;
  const refs = contactables(c);
  const personaId = c.resultado?.candidato?.persona_id ?? c.personaId;
  const preguntable = (i: number) => {
    const x = claims.experiencias[i];
    return !!x && !!x.fin && refs.some((r) => r.etapa === i);
  };

  // Once the critical claims are marked (lib/revision.ts), only those go to referees, up to the same cap.
  const conCriticas = perfil.checkOrder.some((id) => perfil.checks[id].critical);
  const tope = conCriticas ? (perfil.revision?.tope ?? MAX_AFIRMACIONES) : MAX_AFIRMACIONES;
  const out: Objetivo[] = [];
  for (const id of perfil.checkOrder) {
    const ch = perfil.checks[id];
    if (ch.status === "verified") continue;
    if (conCriticas && !ch.critical) continue;
    const m = /^e(\d+)-(co|role|dates)$/.exec(id);
    if (m) {
      const i = Number(m[1]);
      if (preguntable(i)) out.push({ checkId: id, tipo: m[2] as TipoObjetivo, etapa: i, afirmacion: ch.claimed });
      continue;
    }
    if (/^logro-\d+$/.test(id)) {
      const i = etapaDeLogro(claims, personaId, ch.claimed);
      if (i !== null && preguntable(i)) out.push({ checkId: id, tipo: "logro", etapa: i, afirmacion: ch.claimed });
    }
  }
  return out
    .sort((a, b) => RANGO[perfil.checks[a.checkId].status] - RANGO[perfil.checks[b.checkId].status])
    .slice(0, tope);
}

function preguntaPara(o: Objetivo, candidato: string, empresa: string): string {
  const n = nombreCorto(candidato);
  switch (o.tipo) {
    case "co":
      return `What do you remember of ${n}'s time at ${empresa}, and what did they do there?`;
    case "role":
      return `What was ${n}'s role at ${empresa}, and who did they report to?`;
    case "dates":
      return `Do you remember roughly when ${n} joined ${empresa} and when they left?`;
    case "logro":
      return `What were ${n}'s main achievements at ${empresa}, and what was their part in them?`;
  }
}

/** The messages: 2 referees per claim, at most 2 questions per referee, grouped by referee. */
export function prepararContactos(c: CandidatoPos, perfil: Perfil, empresaCliente: string): ContactoRef[] {
  const claims = c.claims!;
  const refs = contactables(c);
  const candidato = claims.nombre || c.nombre;
  const porPersona = new Map<string, ContactoRef>();
  const ahora = new Date().toISOString();

  for (const o of elegirObjetivos(c, perfil)) {
    const empresa = claims.experiencias[o.etapa].empresa;
    let usados = 0;
    for (const r of refs.filter((x) => x.etapa === o.etapa)) {
      if (usados === REFERENTES_POR_AFIRMACION) break;
      let ct = porPersona.get(r.persona_id);
      if (ct && (ct.preguntas.length >= PREGUNTAS_POR_REFERENTE || ct.preguntas[0].etapa !== o.etapa)) continue;
      if (!ct) {
        ct = {
          id: `ref-${r.persona_id}`,
          referente: r,
          empresa,
          asunto: `Tell us about ${candidato} at ${empresa}`,
          cuerpo: "",
          preguntas: [],
          enviado: ahora,
          estado: "borrador",
        };
        porPersona.set(r.persona_id, ct);
      }
      ct.preguntas.push({ checkId: o.checkId, tipo: o.tipo, etapa: o.etapa, afirmacion: o.afirmacion, texto: preguntaPara(o, candidato, empresa) });
      usados++;
    }
  }

  // The message never says which company is hiring, for which position, nor that a CV is being checked:
  // the referee must not learn where the candidate is applying. It is signed by RefCheck, on behalf of
  // "a company" of the network. `empresaCliente` is kept in the signature for callers, on purpose unused here.
  void empresaCliente;
  for (const ct of porPersona.values())
    ct.cuerpo = [
      `Hi ${nombreCorto(ct.referente.nombre)},`,
      "",
      // No questions in the message: the assistant behind the link asks them (the email only invites).
      `I'm writing from RefCheck on behalf of the hiring team of a company in our network. I understand you worked with ${candidato} at ${ct.empresa} (${ct.referente.coincidencia}), and a couple of minutes of your memory would really help.`,
      "",
      "Our assistant will ask you a few short questions about that time. You can talk or type, whichever you prefer, and stop whenever you like.",
      "",
      "Thanks a lot,",
      "The RefCheck team",
    ].join("\n");
  return [...porPersona.values()];
}

// —— replies without Claude: built from the truth, or read with simple rules ——

const numeros = (s: string) => (s.match(/\d+(?:[.,]\d+)?/g) ?? []).map((n) => n.replace(",", "."));

/** What a referee who remembers the stage well would answer, and how that compares with the CV. */
export function respuestaDeterminista(
  p: PreguntaRef,
  v: Verdad,
  x: CvClaims["experiencias"][number],
): { frase: string; clasificacion: Clasificacion } {
  const empresa = x.empresa;
  switch (p.tipo) {
    case "co":
      return v.fuente
        ? { frase: `Yes, we worked together at ${empresa}; their title was ${v.puesto}.`, clasificacion: "confirma" }
        : { frase: `I don't remember them working at ${empresa}.`, clasificacion: "contradice" };
    case "role": {
      if (!v.puesto) return { frase: "I don't know their exact title.", clasificacion: "no_sabe" };
      const d = rangoPuesto(x.puesto) - rangoPuesto(v.puesto);
      if (normalizar(x.puesto) === normalizar(v.puesto) || d <= 0)
        return { frase: `Their title was ${v.puesto}.`, clasificacion: "confirma" };
      return d === 1
        ? { frase: `Their title was ${v.puesto}; I wouldn't call it ${x.puesto}.`, clasificacion: "matiza" }
        : { frase: `Their title was ${v.puesto}, nothing like ${x.puesto}.`, clasificacion: "contradice" };
    }
    case "dates": {
      if (!v.inicio) return { frase: "I couldn't tell you the dates.", clasificacion: "no_sabe" };
      const ini = aMeses(x.inicio);
      const fin = aMeses(x.fin ?? HOY)!;
      const d = Math.max(ini === null ? 0 : Math.abs(ini - aMeses(v.inicio)!), Math.abs(fin - aMeses(v.fin ?? HOY)!));
      const frase = `They were there from around ${v.inicio} to ${v.fin ?? "now"}.`;
      return { frase, clasificacion: d <= 3 ? "confirma" : d <= 9 ? "matiza" : "contradice" };
    }
    case "logro": {
      const l = v.logros[0];
      if (!l) return { frase: "I can't recall anything specific.", clasificacion: "no_sabe" };
      const reg = new Set(numeros(l.descripcion));
      const todos = numeros(p.afirmacion).every((n) => reg.has(n));
      return { frase: `What I remember: ${l.descripcion}. Their part: ${l.papel}.`, clasificacion: todos ? "confirma" : "matiza" };
    }
  }
}

/** A typed reply read with simple rules, when there is no key. */
export function clasificarDeterminista(texto: string): { clasificacion: Clasificacion; cita: string } {
  const cita = (texto.trim().split(/(?<=[.!?])\s+/)[0] ?? texto).trim();
  const t = ` ${normalizar(texto)} `;
  const clasificacion: Clasificacion = /\b(no se|not sure|don ?t know|no lo se|no recuerdo|don ?t remember)\b/.test(t)
    ? "no_sabe"
    : /\b(no|not|never|nunca|didn ?t|wasn ?t|wrong|falso)\b/.test(t)
      ? "contradice"
      : /\b(but|pero|although|aunque|more like|mas bien)\b/.test(t)
        ? "matiza"
        : /\b(yes|si|correct|exact|confirm|right|cierto)\b/.test(t)
          ? "confirma"
          : "no_sabe";
  return { clasificacion, cita };
}

// —— into the profile ——

const ESTADO: Record<Exclude<Clasificacion, "no_sabe">, { status: Status; confidence: number }> = {
  contradice: { status: "false", confidence: 80 },
  matiza: { status: "partial", confidence: 75 },
  confirma: { status: "verified", confidence: 85 },
};

const TEXTO: Record<Clasificacion, string> = {
  confirma: "confirms",
  matiza: "qualifies",
  contradice: "contradicts",
  no_sabe: "doesn't know",
};

/**
 * Lays the referees' answers over the profile's checks: confirmed if one confirms and nobody contradicts.
 * A claim that was already false keeps that verdict unless a referee confirms it.
 */
export function aplicarReferentes(checks: Record<string, Check>, contactos: ContactoRef[] | null | undefined) {
  if (!contactos?.length) return;
  const porCheck = new Map<string, { ct: ContactoRef; p: PreguntaRef }[]>();
  for (const ct of contactos)
    for (const p of ct.preguntas) porCheck.set(p.checkId, [...(porCheck.get(p.checkId) ?? []), { ct, p }]);

  for (const [id, items] of porCheck) {
    const prev = checks[id];
    if (!prev) continue;
    const quien = (ct: ContactoRef) => `${ct.referente.nombre} (${ct.referente.rol_actual.toLowerCase()})`;
    const respondidas = items.filter((x) => x.p.respuesta);
    const pendientes = items.filter((x) => !x.p.respuesta);
    const metodo = [
      `Asked ${items.map((x) => quien(x.ct)).join(" and ")}, who overlapped with them at ${items[0].ct.empresa}.`,
      ...(respondidas.length ? ["Replies read by Claude, quoting the referee's own words."] : []),
      ...(pendientes.length ? [`Awaiting reply from ${pendientes.map((x) => x.ct.referente.nombre).join(" and ")}.`] : []),
    ];
    const fuentes = respondidas.map(({ ct, p }) => ({
      kind: "Reference",
      name: `${ct.referente.nombre}, ${ct.referente.rol_actual}`,
      detail: `${TEXTO[p.respuesta!.clasificacion][0].toUpperCase()}${TEXTO[p.respuesta!.clasificacion].slice(1)}: “${p.respuesta!.cita}”`,
    }));
    const de = (c: Clasificacion) => respondidas.find((x) => x.p.respuesta!.clasificacion === c);
    const gana = de("contradice") ?? de("confirma") ?? de("matiza");

    if (!gana) {
      checks[id] = { ...prev, method: [...prev.method, ...metodo], sources: [...fuentes, ...prev.sources] };
      continue;
    }
    const clas = gana.p.respuesta!.clasificacion as Exclude<Clasificacion, "no_sabe">;
    // What the records already contradict stays contradicted when a referee only qualifies it: their words
    // go in as one more source, they don't soften it.
    if (prev.status === "false" && clas === "matiza") {
      checks[id] = { ...prev, method: [...prev.method, ...metodo], sources: [...fuentes, ...prev.sources] };
      continue;
    }
    const cita = gana.p.respuesta!.cita;
    checks[id] = {
      ...prev,
      ...ESTADO[clas],
      found: `${gana.ct.referente.nombre} ${TEXTO[clas]}: “${cita}”`,
      method: [...prev.method, ...metodo],
      sources: [...fuentes, ...prev.sources],
      question:
        clas === "confirma"
          ? undefined
          : `${gana.ct.referente.nombre}, who worked with you at ${gana.ct.empresa}, remembers it differently: “${cita.replace(/[.!?]+$/, "")}”. What explains the difference?`,
    };
  }
}

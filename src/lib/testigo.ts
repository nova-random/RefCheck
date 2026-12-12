// The referee's own page (/witness/<token>): each approved message gets a link, signed so it can't be guessed
// or edited, that says which position, candidate and message it is about. The referee answers there by chat or
// voice (components/fc/WitnessChat.tsx, WitnessVoice.tsx) and the answer goes through the same path as a typed
// reply (responderReferente), so the profile updates as usual. The recruiter's screen picks it up on its own.
// Needs the candidate on the server (Supabase or Redis in production, see kv.ts): the referee's browser has no copy.
import { createHmac, timingSafeEqual } from "node:crypto";
import { conversacionDe, type Conversacion } from "./candidate-area";
import type { CandidatoPos } from "./positions";
import type { ContactoRef } from "./referentes";
import { responderReferente } from "./referentes-servidor";
import { ErrorUsuario } from "./server";
import { modificar, obtener } from "./store";

/** What kind of claim each check is about, for the agent. */
const QUE_AFIRMA = { co: "Worked there", role: "Job title", dates: "Dates", logro: "Achievement" } as const;

export interface DestinoTestigo {
  /** Position, candidate and message ids. */
  p: string;
  c: string;
  r: string;
}

/** The signing key: TESTIGO_SECRETO, or another server-only secret already there. Locally a fixed one is enough. */
function secreto(): string | null {
  const e = process.env;
  return e.TESTIGO_SECRETO || e.SUPABASE_SERVICE_ROLE_KEY || e.KV_REST_API_TOKEN || e.UPSTASH_REDIS_REST_TOKEN || (e.VERCEL ? null : "fast-check-local");
}

const firma = (datos: string, clave: string) => createHmac("sha256", clave).update(`testigo:${datos}`).digest("base64url").slice(0, 24);

export function firmarToken(d: DestinoTestigo, clave = secreto()): string | null {
  if (!clave) return null;
  const datos = Buffer.from(JSON.stringify([d.p, d.c, d.r])).toString("base64url");
  return `${datos}.${firma(datos, clave)}`;
}

export function leerToken(token: string, clave = secreto()): DestinoTestigo | null {
  if (!clave || token.length > 600) return null;
  const [datos, f, ...resto] = token.split(".");
  if (!datos || !f || resto.length) return null;
  const esperada = Buffer.from(firma(datos, clave));
  const dada = Buffer.from(f);
  if (dada.length !== esperada.length || !timingSafeEqual(dada, esperada)) return null;
  try {
    const [p, c, r] = JSON.parse(Buffer.from(datos, "base64url").toString("utf8")) as unknown[];
    return typeof p === "string" && typeof c === "string" && typeof r === "string" ? { p, c, r } : null;
  } catch {
    return null;
  }
}

/** Where the app is served, for links in emails: APP_URL, Vercel's production domain, or the request's origin. */
export function baseUrl(origen: string): string {
  const e = process.env;
  if (e.APP_URL) return e.APP_URL.replace(/\/+$/, "");
  if (e.VERCEL_PROJECT_PRODUCTION_URL) return `https://${e.VERCEL_PROJECT_PRODUCTION_URL}`;
  return origen;
}

const esLocal = (u: string) => /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?\//i.test(u);

/**
 * Gives every approved message without one its link. Drafts get none: nothing is sent before approval.
 * A link made on a developer's machine (localhost, same shared storage) is made again from a public
 * address as soon as one is known, so nobody gets a link they can't open.
 */
export function ponerEnlaces(c: CandidatoPos, posId: string, base: string): CandidatoPos {
  const falta = (ct: ContactoRef) => ct.estado !== "borrador" && (!ct.enlace || (esLocal(ct.enlace) && !esLocal(`${base}/`)));
  if (!c.referentes?.some(falta)) return c;
  return {
    ...c,
    referentes: c.referentes.map((ct) => {
      if (!falta(ct)) return ct;
      const token = firmarToken({ p: posId, c: c.id, r: ct.id });
      return token ? { ...ct, enlace: `${base}/witness/${token}` } : ct;
    }),
  };
}

/**
 * The browser's copy of a candidate doesn't know about replies the referees gave through their link: those
 * are only on the server. Takes them from there, for the same message of the same round.
 */
export function fusionarRespuestas(navegador: CandidatoPos, servidor: CandidatoPos | undefined): CandidatoPos {
  const suyas = new Map((servidor?.referentes ?? []).filter((ct) => ct.respuesta?.origen === "testigo").map((ct) => [ct.id, ct]));
  if (!suyas.size || !navegador.referentes) return navegador;
  let cambia = false;
  const referentes = navegador.referentes.map((ct) => {
    const s = suyas.get(ct.id);
    if (!s || ct.estado === "respondido" || s.enviado !== ct.enviado) return ct;
    cambia = true;
    return { ...s, envio: ct.envio ?? s.envio, email: ct.email ?? s.email };
  });
  return cambia ? { ...navegador, referentes } : navegador;
}

async function cargar(token: string): Promise<{ d: DestinoTestigo; c: CandidatoPos; ct: ContactoRef } | null> {
  const d = leerToken(token);
  if (!d) return null;
  const c = (await obtener(d.p))?.candidatos.find((x) => x.id === d.c);
  const ct = c?.referentes?.find((x) => x.id === d.r);
  if (!c || !ct || ct.estado === "borrador" || !ct.preguntas.length) return null;
  return { d, c, ct };
}

/**
 * What the witness page shows. A real link opens that referee's conversation, with the questions the recruiter
 * approved; any other token opens the demo conversation (nothing is saved from it). Null: a signed link whose
 * message no longer exists (asked again, or the candidate isn't on this server).
 */
export async function conversacionTestigo(token: string): Promise<Conversacion | null> {
  if (!leerToken(token)) return conversacionDe(token);
  const x = await cargar(token);
  return x ? conversacionDeContacto(x.c, x.ct) : null;
}

/** What the assistant needs to talk with this referee, by link or by phone (lib/llamada.ts). */
export function conversacionDeContacto(c: CandidatoPos, ct: ContactoRef): Conversacion {
  const exp = c.claims?.experiencias[ct.preguntas[0].etapa];
  return {
    testigo: ct.referente.nombre,
    candidato: c.claims?.nombre || c.nombre,
    empresa: ct.empresa,
    puesto: exp?.puesto ?? "Their time there",
    fechas: exp ? `${exp.inicio ?? "?"} – ${exp.fin ?? "now"}` : ct.referente.coincidencia,
    coincidencia: `at ${ct.empresa} at the same time as you`,
    preguntas: ct.preguntas.map((p) => p.texto),
    afirmaciones: ct.preguntas.map((p) => `${QUE_AFIRMA[p.tipo]}: ${p.afirmacion}`),
    consentimiento: c.autorizacion === "si",
    idioma: ct.email?.idioma ?? null,
    respondida: ct.estado === "respondido",
  };
}

export interface RespuestaTestigo {
  /** The whole answer as the recruiter will read it: the chat's questions and answers, or the call's transcript. */
  texto: string;
  /** From the chat: one answer per question (null when skipped). */
  porPregunta?: (string | null)[];
}

/** The referee answered through their link: read like any reply, saved on the server. Only once per message. */
export async function guardarRespuestaTestigo(token: string, r: RespuestaTestigo) {
  const texto = r.texto?.trim().slice(0, 8000);
  if (!texto) throw new ErrorUsuario("The answer is empty.");
  const x = await cargar(token);
  if (!x) throw new ErrorUsuario("This link is no longer valid.", 404);
  if (x.ct.estado === "respondido") throw new ErrorUsuario("These answers were already sent. Thank you!", 409);

  const porPregunta = r.porPregunta?.slice(0, x.ct.preguntas.length).map((s) => (typeof s === "string" ? s.slice(0, 2000) : null));
  const nuevo = (await responderReferente(x.c, x.d.r, texto, { origen: "testigo", porPregunta })).referentes!.find((ct) => ct.id === x.d.r)!;

  // Only this message changes, on whatever the server has now.
  await modificar((ps) => {
    const c = ps.find((p) => p.id === x.d.p)?.candidatos.find((y) => y.id === x.d.c);
    if (c?.referentes) c.referentes = c.referentes.map((ct) => (ct.id === nuevo.id && ct.estado !== "respondido" ? nuevo : ct));
  });
  return nuevo.preguntas.map((p) => p.respuesta!);
}

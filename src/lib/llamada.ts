// Calling a referee on the phone: the same ElevenLabs voice agent as the witness page, through a Twilio number
// imported in ElevenLabs (ELEVENLABS_PHONE_NUMBER_ID). ElevenLabs carries the audio, so this server only starts the
// call and later reads how it went. When it ends, the transcript is read like any reply (responderReferente).
// Nobody types a number: a referee is called, on top of the e-mail, only when our database has their number
// (lib/telefonos.ts). That table is the allow-list; the number never goes into the candidate's data or the browser.
import type { Conversacion } from "./candidate-area";
import type { CandidatoPos } from "./positions";
import type { ContactoRef, LlamadaRef } from "./referentes";
import { telefonosDe } from "./telefonos";
import { variablesTestigo } from "./variables-testigo";

const API = "https://api.elevenlabs.io/v1/convai";
/** A call nobody has news of after this long is given up (ElevenLabs keeps "processing" briefly after hanging up). */
const SIN_NOTICIAS_MS = 20 * 60 * 1000;

export interface ConfigLlamada {
  clave: string | null;
  agente: string | null;
  /** The Twilio number as ElevenLabs knows it (Agents → Phone numbers). */
  numero: string | null;
}

const limpio = (s: string | undefined) => s?.trim() || null;

export function configLlamada(env: Record<string, string | undefined> = process.env): ConfigLlamada {
  return { clave: limpio(env.ELEVENLABS_API_KEY), agente: limpio(env.ELEVENLABS_AGENT_ID), numero: limpio(env.ELEVENLABS_PHONE_NUMBER_ID) };
}

/** A number as typed ("600 11 12 22", "+34 600-111-222", "0034…") in E.164, or null. Nine digits alone are Spanish. */
export function normalizarTelefono(texto: string): string | null {
  let t = texto.replace(/[\s().-]/g, "");
  if (t.startsWith("00")) t = `+${t.slice(2)}`;
  if (/^[6789]\d{8}$/.test(t)) t = `+34${t}`;
  return /^\+[1-9]\d{7,14}$/.test(t) ? t : null;
}

/** How a number is shown in the app: only the prefix and the last three digits. */
export const ocultarTelefono = (t: string) => `${t.slice(0, 3)} ··· ··· ${t.slice(-3)}`;

/** Why calls can't be made on this server, or null when they can. */
export function sinLlamadas(cfg: ConfigLlamada): string | null {
  if (!cfg.clave || !cfg.agente) return "The voice agent isn't set up on this server.";
  if (!cfg.numero) return "Phone calls aren't set up yet: there is no ELEVENLABS_PHONE_NUMBER_ID.";
  return null;
}

type Fetch = typeof fetch;

/** Starts the call. The agent gets the same facts as on the witness page; the call starts in the referee's language. */
export async function llamar(
  ct: ContactoRef,
  conv: Conversacion,
  telefono: string,
  { cfg = configLlamada(), pedir = fetch as Fetch, ahora = new Date() }: { cfg?: ConfigLlamada; pedir?: Fetch; ahora?: Date } = {},
): Promise<ContactoRef> {
  if (ct.estado === "borrador") throw new Error("That message hasn't been approved yet.");
  if (ct.estado === "respondido") throw new Error("This referee already answered.");
  if (ct.llamada?.estado === "llamando") throw new Error("A call to this referee is already going on.");
  const a = normalizarTelefono(telefono);
  if (!a) throw new Error("The number we have for this referee doesn't look right.");
  const falta = sinLlamadas(cfg);
  if (falta) throw new Error(falta);

  const { idioma, variables } = variablesTestigo(conv);
  const res = await pedir(`${API}/twilio/outbound-call`, {
    method: "POST",
    headers: { "xi-api-key": cfg.clave!, "Content-Type": "application/json" },
    body: JSON.stringify({
      agent_id: cfg.agente,
      agent_phone_number_id: cfg.numero,
      to_number: a,
      conversation_initiation_client_data: { dynamic_variables: variables, conversation_config_override: { agent: { language: idioma } } },
    }),
  });
  const r = (await res.json().catch(() => ({}))) as { success?: boolean; message?: string; conversation_id?: string; detail?: unknown };
  if (!res.ok || r.success === false || !r.conversation_id) throw new Error(`The call couldn't start: ${porQueFallo(r, res.status)}`);
  return { ...ct, llamada: { estado: "llamando", a: ocultarTelefono(a), en: ahora.toISOString(), conversacion: r.conversation_id } };
}

/**
 * Calls every referee who was just invited and whose number we have (lib/telefonos.ts), once: on top of the e-mail.
 * A call that can't start is recorded as failed, with the reason, so it isn't tried on every request; the
 * recruiter can try again (`otraVez`, the contact id). Never throws: the e-mails sent just before must be saved.
 */
export async function llamarPendientes(
  c: CandidatoPos,
  conversacion: (c: CandidatoPos, ct: ContactoRef) => Conversacion,
  {
    otraVez,
    cfg = configLlamada(),
    pedir = fetch as Fetch,
    telefonos = telefonosDe,
  }: { otraVez?: string; cfg?: ConfigLlamada; pedir?: Fetch; telefonos?: (ids: string[]) => Promise<Map<string, string>> } = {},
): Promise<CandidatoPos> {
  const toca = (ct: ContactoRef) =>
    ct.estado === "enviado" && (!ct.llamada || (ct.id === otraVez && ct.llamada.estado !== "llamando" && ct.llamada.estado !== "terminada"));
  const candidatos = (c.referentes ?? []).filter(toca);
  if (!candidatos.length) return c;
  const numeros = await telefonos(candidatos.map((ct) => ct.referente.persona_id));
  let actual = c;
  for (const ct of candidatos) {
    const telefono = numeros.get(ct.referente.persona_id);
    if (!telefono) continue;
    let nuevo: ContactoRef;
    try {
      nuevo = await llamar(ct, conversacion(actual, ct), telefono, { cfg, pedir });
    } catch (e) {
      nuevo = { ...ct, llamada: { estado: "fallida", a: ocultarTelefono(telefono), en: new Date().toISOString(), motivo: (e as Error).message } };
    }
    actual = { ...actual, referentes: actual.referentes!.map((x) => (x.id === ct.id ? nuevo : x)) };
  }
  return actual;
}

/** ElevenLabs' reason in plain words: its message, wherever it put it. */
function porQueFallo(r: { message?: string; detail?: unknown }, status: number): string {
  const d = r.detail as { message?: unknown; msg?: unknown }[] | { message?: unknown } | string | undefined;
  const dentro = typeof d === "string" ? d : Array.isArray(d) ? d.map((x) => x?.message ?? x?.msg).filter(Boolean).join("; ") : d?.message;
  const texto = String(r.message || dentro || `ElevenLabs answered ${status}`).trim().slice(0, 200);
  return /[.!?]$/.test(texto) ? texto : `${texto}.`;
}

/** What ElevenLabs says about a conversation (GET /v1/convai/conversations/:id), the fields used here. */
export interface DatosConversacion {
  status: "initiated" | "in-progress" | "processing" | "done" | "failed";
  transcript?: { role: "user" | "agent"; message?: string | null }[];
  metadata?: {
    call_duration_secs?: number;
    termination_reason?: string;
    error?: { code?: number; reason?: string } | null;
    phone_call?: { call_result?: "answered" | "voicemail" | "busy" | "no_answer" | "failed" } | null;
  };
}

const NO_CONTESTO = { voicemail: "It went to voicemail.", busy: "The line was busy.", no_answer: "Nobody picked up.", failed: "The call didn't go through." } as const;

/**
 * How the call stands now. While it lasts, nothing changes. When it is over: the transcript to read as the reply
 * (only if the referee said something), or why there is none.
 */
export function leerLlamada(ct: ContactoRef, d: DatosConversacion, ahora = Date.now()): { llamada: LlamadaRef; texto: string | null } {
  const ll = ct.llamada!;
  const segundos = d.metadata?.call_duration_secs;
  if (d.status === "initiated" || d.status === "in-progress" || d.status === "processing") {
    if (ahora - Date.parse(ll.en) < SIN_NOTICIAS_MS) return { llamada: ll, texto: null };
    return { llamada: { ...ll, estado: "fallida", motivo: "No news of the call after 20 minutes." }, texto: null };
  }
  const resultado = d.metadata?.phone_call?.call_result;
  if (d.status === "failed" || resultado === "failed") {
    return { llamada: { ...ll, estado: "fallida", motivo: d.metadata?.error?.reason || NO_CONTESTO.failed }, texto: null };
  }
  const dicho = (d.transcript ?? []).filter((t) => t.message?.trim());
  if ((resultado && resultado !== "answered") || !dicho.some((t) => t.role === "user")) {
    const motivo = resultado && resultado !== "answered" ? NO_CONTESTO[resultado] : "They picked up but didn't say anything.";
    return { llamada: { ...ll, estado: "sin_respuesta", motivo, ...(segundos != null ? { segundos } : {}) }, texto: null };
  }
  const texto = dicho.map((t) => `${t.role === "agent" ? "Assistant" : ct.referente.nombre}: ${t.message!.trim()}`).join("\n");
  return { llamada: { ...ll, estado: "terminada", ...(segundos != null ? { segundos } : {}) }, texto };
}

/**
 * Looks at every call still going on for this candidate. A finished one updates its contact, and its transcript
 * goes to `responder` (the same reading as an answer given on the witness page). Safe to call on every request.
 */
export async function seguirLlamadas(
  c: CandidatoPos,
  responder: (c: CandidatoPos, contactoId: string, texto: string) => Promise<CandidatoPos>,
  { cfg = configLlamada(), pedir = fetch as Fetch }: { cfg?: ConfigLlamada; pedir?: Fetch } = {},
): Promise<CandidatoPos> {
  const vivas = (c.referentes ?? []).filter((ct) => ct.estado === "enviado" && ct.llamada?.estado === "llamando" && ct.llamada.conversacion);
  if (!vivas.length || !cfg.clave) return c;
  let actual = c;
  for (const ct of vivas) {
    try {
      const res = await pedir(`${API}/conversations/${encodeURIComponent(ct.llamada!.conversacion!)}`, { headers: { "xi-api-key": cfg.clave }, cache: "no-store" });
      if (!res.ok) continue;
      const { llamada, texto } = leerLlamada(ct, (await res.json()) as DatosConversacion);
      if (llamada === ct.llamada) continue;
      actual = { ...actual, referentes: actual.referentes!.map((x) => (x.id === ct.id ? { ...x, llamada } : x)) };
      if (texto) actual = await responder(actual, ct.id, texto);
    } catch (e) {
      console.error(`Couldn't read the call to ${ct.referente.nombre}:`, e);
    }
  }
  return actual;
}

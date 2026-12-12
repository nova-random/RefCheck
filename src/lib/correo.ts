// Sending the approved reference-check messages (lib/referentes.ts) by email, through Resend's REST API.
// Demo safety comes first: a message only really leaves when its address is in CORREO_PERMITIDOS, or when
// CORREO_REDIRIGIR sends everything to one of our own inboxes (the real recipient goes in the subject and
// body). Anything else, and everything when there is no RESEND_API_KEY, stays in the outbox: recorded on
// the message (envio.estado = "en_bandeja"), never sent. A message that was sent is never sent again.
import { htmlInvitacion } from "./correo-html";
import type { CandidatoPos } from "./positions";
import type { ContactoRef, EnvioRef } from "./referentes";

export interface ConfigCorreo {
  clave: string | null;
  remitente: string | null;
  /** Lowercased addresses we may really write to. */
  permitidos: Set<string>;
  redirigir: string | null;
}

const limpio = (s: string | undefined) => s?.trim() || null;
const normal = (s: string) => s.trim().toLowerCase();

export function configCorreo(env: Record<string, string | undefined> = process.env): ConfigCorreo {
  return {
    clave: limpio(env.RESEND_API_KEY),
    remitente: limpio(env.CORREO_REMITENTE),
    permitidos: new Set((env.CORREO_PERMITIDOS ?? "").split(",").map(normal).filter(Boolean)),
    redirigir: limpio(env.CORREO_REDIRIGIR),
  };
}

export type Decision =
  | { modo: "enviar"; a: string; original: string; redirigido: boolean }
  | { modo: "bandeja"; a: string; motivo: string };

/** Where a message to this address goes: really out (to whom), or to the outbox (and why). */
export function decidirEnvio(direccion: string, cfg: ConfigCorreo): Decision {
  const original = direccion.trim();
  if (!cfg.clave) return { modo: "bandeja", a: original, motivo: "No RESEND_API_KEY: outbox mode." };
  if (!cfg.remitente) return { modo: "bandeja", a: original, motivo: "No CORREO_REMITENTE set." };
  if (cfg.redirigir) return { modo: "enviar", a: cfg.redirigir, original, redirigido: true };
  if (cfg.permitidos.has(normal(original))) return { modo: "enviar", a: original, original, redirigido: false };
  return { modo: "bandeja", a: original, motivo: "Not in CORREO_PERMITIDOS: kept in the outbox." };
}

export interface Correo {
  to: string;
  subject: string;
  /** The fallback, and what clients that don't show HTML display. */
  text: string;
  html?: string;
}

/** The message as it goes out: the approved text plus, when there is one, the referee's own link (lib/testigo.ts). */
export function cuerpoConEnlace(ct: ContactoRef): string {
  if (!ct.enlace) return ct.cuerpo;
  // The only way to answer is the link: replies to the email are not read.
  const enlace = `Answer here, by chat or by voice (two or three minutes):\n${ct.enlace}`;
  const firma = ct.cuerpo.lastIndexOf("\n\nThanks a lot,");
  return firma < 0 ? `${ct.cuerpo}\n\n${enlace}` : `${ct.cuerpo.slice(0, firma)}\n\n${enlace}${ct.cuerpo.slice(firma)}`;
}

export function componerCorreo(ct: ContactoRef, d: Extract<Decision, { modo: "enviar" }>): Correo {
  const cuerpo = cuerpoConEnlace(ct);
  if (!d.redirigido) return { to: d.a, subject: ct.asunto, text: cuerpo, html: htmlInvitacion(ct) };
  return {
    to: d.a,
    subject: `[Demo · for ${ct.referente.nombre} <${d.original}>] ${ct.asunto}`,
    text: `[Demo redirect: this message was meant for ${ct.referente.nombre} <${d.original}>.]\n\n${cuerpo}`,
    html: htmlInvitacion(ct, { paraOriginal: { nombre: ct.referente.nombre, direccion: d.original } }),
  };
}

export type Enviar = (
  correo: Correo,
  opciones: { clave: string; remitente: string; idempotencia: string },
) => Promise<{ id: string }>;

/** Resend REST API, no SDK. The idempotency key makes Resend drop a second request for the same message. */
export const enviarResend: Enviar = async (correo, { clave, remitente, idempotencia }) => {
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      authorization: `Bearer ${clave}`,
      "content-type": "application/json",
      "idempotency-key": idempotencia,
    },
    body: JSON.stringify({
      from: remitente,
      to: [correo.to],
      subject: correo.subject,
      text: correo.text,
      ...(correo.html ? { html: correo.html } : {}),
    }),
  });
  const d = (await r.json().catch(() => ({}))) as { id?: string; message?: string };
  if (!r.ok || !d.id) throw new Error(d.message ?? `Resend answered ${r.status}.`);
  return { id: d.id };
};

/** A failed delivery is tried again on its own this many times in all, a minute apart; then only by hand. */
export const MAX_INTENTOS = 3;
const ESPERA_REINTENTO_MS = 60_000;

const reintentable = (e: EnvioRef, ahora: number) =>
  e.estado === "fallido" && (e.intentos ?? 1) < MAX_INTENTOS && !!e.en && ahora - new Date(e.en).getTime() >= ESPERA_REINTENTO_MS;

/**
 * Approved messages (estado "enviado") whose delivery hasn't been settled yet, or failed and may be tried
 * again. Replied or draft ones are left alone.
 */
const pendiente = (ct: ContactoRef, ahora = Date.now()) =>
  ct.estado === "enviado" && (!ct.envio || ct.envio.estado === "esperando_email" || reintentable(ct.envio, ahora));

/** The recruiter asks to try a failed (or outboxed) message again: it goes on the next delivery round. */
export function reintentar(ct: ContactoRef): ContactoRef {
  if (ct.estado !== "enviado" || !ct.envio || (ct.envio.estado !== "fallido" && ct.envio.estado !== "en_bandeja")) return ct;
  return { ...ct, envio: { estado: "esperando_email", intentos: ct.envio.intentos ?? 1 } };
}

/** The recruiter typed the referee's address (none was found, or the found one was wrong). */
export function ponerEmail(ct: ContactoRef, direccion: string): ContactoRef {
  const d = direccion.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d)) throw new Error("That email address doesn't look right.");
  if (ct.estado === "borrador" || ct.envio?.estado === "enviado") return ct;
  return { ...ct, email: { direccion: d, fuente: "manual", nota: "Entered by the recruiter." }, envio: { estado: "esperando_email", ...(ct.envio?.intentos ? { intentos: ct.envio.intentos } : {}) } };
}

/**
 * Tries to deliver one approved message. Idempotent: a message already sent, in the outbox or failed comes
 * back unchanged, so it is never sent twice; one without an address waits for it.
 */
export async function enviarContacto(
  ct: ContactoRef,
  candidatoId: string,
  { cfg = configCorreo(), enviar = enviarResend }: { cfg?: ConfigCorreo; enviar?: Enviar } = {},
): Promise<ContactoRef> {
  if (!pendiente(ct)) return ct;
  const direccion = ct.email?.direccion?.trim();
  if (!direccion) return ct.envio?.estado === "esperando_email" ? ct : { ...ct, envio: { estado: "esperando_email", ...(ct.envio?.intentos ? { intentos: ct.envio.intentos } : {}) } };

  const en = new Date().toISOString();
  const intentos = (ct.envio?.intentos ?? 0) + 1;
  const d = decidirEnvio(direccion, cfg);
  let envio: EnvioRef;
  if (d.modo === "bandeja") {
    console.info(`[correo] outbox: ${ct.id} to ${d.a} (${d.motivo})`);
    envio = { estado: "en_bandeja", a: d.a, en, error: d.motivo, intentos };
  } else {
    try {
      const { id } = await enviar(componerCorreo(ct, d), {
        clave: cfg.clave!,
        remitente: cfg.remitente!,
        // A new key per attempt: Resend would otherwise replay the first (failed) answer.
        idempotencia: `ref-${candidatoId}-${ct.id}-${ct.enviado}${intentos > 1 ? `-${intentos}` : ""}`,
      });
      envio = { estado: "enviado", a: d.a, en, id_proveedor: id, intentos };
    } catch (error) {
      console.error(`[correo] sending ${ct.id} failed (attempt ${intentos}):`, error);
      envio = { estado: "fallido", a: d.a, en, error: (error as Error).message, intentos };
    }
  }
  return { ...ct, envio };
}

/** Delivers every approved message that can go now. Call it after approving and after each email lookup update. */
export async function enviarPendientes(c: CandidatoPos, opciones?: { cfg?: ConfigCorreo; enviar?: Enviar }): Promise<CandidatoPos> {
  if (!c.referentes?.some((ct) => pendiente(ct))) return c;
  const referentes = await Promise.all(c.referentes.map((ct) => enviarContacto(ct, c.id, opciones)));
  return { ...c, referentes };
}

/** Messages that didn't go out: the outbox. */
export const enBandeja = (cts: ContactoRef[] | null | undefined) => (cts ?? []).filter((ct) => ct.envio?.estado === "en_bandeja");

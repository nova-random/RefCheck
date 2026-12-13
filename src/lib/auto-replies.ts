// Referees nobody can really reach answer by themselves, one at a time. In the demo their messages never get
// to them: they go to our own inbox (CORREO_REDIRIGIR) or stay in the outbox (lib/correo.ts), so their replies
// are simulated from the companies' HR records (responderReferente in lib/referentes-servidor.ts). Not all at
// once: each takes a while after their message went out, and after the reply before theirs, so the profile
// fills in line by line. A referee we call on the phone (lib/llamada.ts) is a real person: never answered for.
// Pure: the route (api/positions/:id/candidates/:cid/referees) asks who is due on every round.
import type { CandidatoPos } from "./positions";
import type { ContactoRef } from "./referentes";

/** A referee takes between these two to answer, counted from their message or from the reply before theirs. */
export const ESPERA_MIN_MS = 20_000;
export const ESPERA_MAX_MS = 30_000;

const normal = (s: string) => s.trim().toLowerCase();

/** The message didn't reach the referee: it went to our own inbox, or stayed in the outbox. */
export function sinDestinatarioReal(ct: ContactoRef): boolean {
  const e = ct.envio;
  if (!e) return false;
  if (e.estado === "en_bandeja") return true;
  const suya = ct.email?.direccion;
  return e.estado === "enviado" && !!e.a && !!suya && normal(e.a) !== normal(suya);
}

/** Whether we answer for this referee: asked, not reachable, and not someone we phone. */
export const respondeSolo = (ct: ContactoRef) => ct.estado === "enviado" && !ct.llamada && sinDestinatarioReal(ct);

/** How long this referee takes: always the same for the same referee. */
export function esperaDe(ct: ContactoRef): number {
  let h = 0;
  for (const ch of ct.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return ESPERA_MIN_MS + (h % (ESPERA_MAX_MS - ESPERA_MIN_MS + 1));
}

/** The referee whose reply is due now, if any: one per round, in the order they were asked. */
export function respuestaPendiente(c: Pick<CandidatoPos, "referentes">, ahora = Date.now()): ContactoRef | null {
  const cts = c.referentes ?? [];
  const siguiente = cts.find(respondeSolo);
  if (!siguiente) return null;
  const anteriores = cts.filter((ct) => ct.respuesta?.origen === "simulada").map((ct) => Date.parse(ct.respuesta!.en));
  const desde = Math.max(Date.parse(siguiente.envio?.en ?? siguiente.enviado), ...anteriores);
  return ahora - desde >= esperaDe(siguiente) ? siguiente : null;
}

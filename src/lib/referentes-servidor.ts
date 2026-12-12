// Server side of the reference check (lib/referentes.ts): prepares the messages and reads the replies,
// with Claude when there is a key and with the deterministic fallbacks when there isn't or it fails.
import { clasificarRespuestas, hayClave, responderComoReferente } from "./claude";
import { perfilCompleto } from "./perfil-verificado";
import type { CandidatoPos, Posicion } from "./positions";
import {
  clasificarDeterminista,
  prepararContactos,
  respuestaDeterminista,
  verdadDe,
  type Clasificacion,
  type ContactoRef,
} from "./referentes";
import { ErrorUsuario } from "./server";

/**
 * The recruiter pressed "Ask referees": the messages are drafted (replacing any earlier round). Nothing is
 * sent until the recruiter approves them (aprobarReferentes).
 */
export async function preguntarReferentes(c: CandidatoPos, pos: Posicion, empresaCliente: string): Promise<CandidatoPos> {
  // Pick from what the data and the agent leave open (critical claims), not from earlier answers.
  const sinRefs = { ...c, referentes: null };
  const perfil = await perfilCompleto(sinRefs, pos, empresaCliente);
  if (!perfil) throw new ErrorUsuario(c.error ?? "This CV hasn't been checked yet.", 409);
  return { ...c, referentes: prepararContactos(c, perfil, empresaCliente) };
}

/** The recruiter approved the drafts (minus the ones they removed): they go out now. */
export function aprobarReferentes(c: CandidatoPos, quitar: string[] = []): CandidatoPos {
  const fuera = new Set(quitar);
  const ahora = new Date().toISOString();
  return {
    ...c,
    referentes: (c.referentes ?? [])
      .filter((ct) => !(ct.estado === "borrador" && fuera.has(ct.id)))
      .map((ct) => (ct.estado === "borrador" ? { ...ct, estado: "enviado" as const, enviado: ahora } : ct)),
  };
}

/** A referee's reply: typed by someone (texto) or simulated from what really happened. */
export async function responderReferente(c: CandidatoPos, contactoId: string, texto?: string | null): Promise<CandidatoPos> {
  const ct = c.referentes?.find((x) => x.id === contactoId);
  if (!ct || !c.claims) throw new ErrorUsuario("That message doesn't exist.", 404);
  if (ct.estado === "borrador") throw new ErrorUsuario("That message hasn't been approved and sent yet.", 409);
  const claims = c.claims;
  const personaId = c.resultado?.candidato?.persona_id ?? c.personaId;
  const etapa = ct.preguntas[0].etapa;
  const x = claims.experiencias[etapa];
  const verdad = verdadDe(claims, personaId, etapa);
  const deterministas = ct.preguntas.map((p) => respuestaDeterminista(p, verdad, x));

  const manual = texto?.trim();
  let respuesta = manual ?? "";
  if (!manual && hayClave()) {
    try {
      respuesta = await responderComoReferente({
        referente: ct.referente,
        candidato: claims.nombre || c.nombre,
        empresa: ct.empresa,
        verdad: {
          puesto: verdad.puesto,
          desde: verdad.inicio,
          hasta: verdad.fin ?? "still there",
          logros: verdad.logros,
          lo_que_dicen_sus_companeros: verdad.feedback.map((f) => f.texto),
        },
        preguntas: ct.preguntas.map((p) => p.texto),
      });
    } catch (error) {
      console.error("Simulated referee failed; using the record:", error);
    }
  }
  if (!respuesta) respuesta = deterministas.map((d, k) => `${k + 1}. ${d.frase}`).join("\n");

  // How each question is answered: Claude reads it; without Claude, a simulated reply already knows, a typed one gets rules.
  let leidas: Record<string, { clasificacion: Clasificacion; cita: string }> | null = null;
  if (hayClave()) {
    try {
      leidas = await clasificarRespuestas(
        ct.preguntas.map((p, k) => ({ id: String(k), afirmacion: `${p.tipo}: ${p.afirmacion}`, pregunta: p.texto })),
        respuesta,
      );
    } catch (error) {
      console.error("Reading the reply failed; using rules:", error);
    }
  }
  const preguntas = ct.preguntas.map((p, k) => {
    const porReglas = manual ? clasificarDeterminista(manual) : { clasificacion: deterministas[k].clasificacion, cita: deterministas[k].frase };
    const l = leidas?.[String(k)];
    // A quote that isn't really in the reply is no quote.
    const r = l && respuesta.includes(l.cita) ? l : l ? { ...l, cita: porReglas.cita } : porReglas;
    return { ...p, respuesta: r };
  });

  const nuevo: ContactoRef = {
    ...ct,
    preguntas,
    estado: "respondido",
    respuesta: { texto: respuesta, origen: manual ? "manual" : "simulada", en: new Date().toISOString() },
  };
  return { ...c, referentes: c.referentes!.map((x) => (x.id === ct.id ? nuevo : x)) };
}

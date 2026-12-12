// Server side of the reference check (lib/referentes.ts): prepares the messages and reads the replies,
// with Claude when there is a key and with the deterministic fallbacks when there isn't or it fails.
import { consultarBusquedaEmails, deducirEmail, hayAgenteContactos, iniciarBusquedaEmails } from "./agente";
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
  // One round only: referees are never asked twice (one message, one conversation).
  if (c.referentes?.some((ct) => ct.estado !== "borrador")) throw new ErrorUsuario("The referees were already asked; we don't write to them twice.", 409);
  // Pick from what the data and the agent leave open (critical claims), not from earlier answers.
  const sinRefs = { ...c, referentes: null };
  const perfil = await perfilCompleto(sinRefs, pos, empresaCliente);
  if (!perfil) throw new ErrorUsuario(c.error ?? "This CV hasn't been checked yet.", 409);
  return { ...c, referentes: prepararContactos(c, perfil, empresaCliente), emails: null };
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

/**
 * The approved messages need an address. Referees found in Nova (persona_id "nova:…") go to the contacts
 * agent, which may reveal their email; nobody else is revealed. The rest, or all of them without the
 * agent, get the usual-pattern guess, labelled as a guess.
 */
export async function buscarEmails(c: CandidatoPos): Promise<CandidatoPos> {
  if (c.emails?.estado === "corriendo") return c;
  const sinEmail = (c.referentes ?? []).filter((ct) => ct.estado !== "borrador" && !ct.email);
  if (!sinEmail.length) return c;
  const enNova = hayAgenteContactos() ? sinEmail.filter((ct) => ct.referente.persona_id.startsWith("nova:")) : [];
  const aAgente = new Set(enNova.map((ct) => ct.id));
  let emails = c.emails ?? null;
  if (enNova.length) {
    try {
      emails = await iniciarBusquedaEmails(
        enNova.map((ct) => ({
          id: ct.id,
          nombre: ct.referente.nombre,
          empresa: ct.empresa,
          rol_actual: ct.referente.rol_actual,
          nova_id: ct.referente.persona_id.slice("nova:".length) || null,
        })),
        `Emails · ${c.claims?.nombre || c.nombre}`,
      );
    } catch (error) {
      console.error("Couldn't start the contacts agent; guessing the addresses:", error);
      aAgente.clear();
    }
  }
  return {
    ...c,
    emails,
    referentes: c.referentes!.map((ct) =>
      ct.estado !== "borrador" && !ct.email && !aAgente.has(ct.id) ? { ...ct, email: deducirEmail(ct.referente.nombre, ct.empresa) } : ct,
    ),
  };
}

/** How the email lookup is going; when it's over, every approved message has an address or says why not. */
export async function actualizarEmails(c: CandidatoPos): Promise<CandidatoPos> {
  if (!c.emails || c.emails.estado !== "corriendo") return c;
  const emails = await consultarBusquedaEmails(c.emails);
  if (emails.estado === "corriendo") return c;
  const ids = new Set(emails.ids);
  return {
    ...c,
    emails,
    referentes: (c.referentes ?? []).map((ct) =>
      ids.has(ct.id) && !ct.email ? { ...ct, email: emails.resultados?.[ct.id] ?? deducirEmail(ct.referente.nombre, ct.empresa) } : ct,
    ),
  };
}

/**
 * A referee's reply: typed by someone (texto), simulated from what really happened, or given by the referee
 * through their link (origen "testigo"). `porPregunta`, when the chat collected one answer per question,
 * lets the rules read each answer on its own when Claude isn't there.
 */
export async function responderReferente(
  c: CandidatoPos,
  contactoId: string,
  texto?: string | null,
  { origen, porPregunta }: { origen?: "manual" | "testigo"; porPregunta?: (string | null)[] } = {},
): Promise<CandidatoPos> {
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
    const suya = porPregunta?.[k]?.trim();
    const porReglas: { clasificacion: Clasificacion; cita: string } = suya
      ? clasificarDeterminista(suya)
      : porPregunta
        ? { clasificacion: "no_sabe", cita: "(skipped)" }
        : manual
          ? clasificarDeterminista(manual)
          : { clasificacion: deterministas[k].clasificacion, cita: deterministas[k].frase };
    const l = leidas?.[String(k)];
    // A quote that isn't really in the reply is no quote.
    const r = l && respuesta.includes(l.cita) ? l : l ? { ...l, cita: porReglas.cita } : porReglas;
    return { ...p, respuesta: r };
  });

  const nuevo: ContactoRef = {
    ...ct,
    preguntas,
    estado: "respondido",
    respuesta: { texto: respuesta, origen: manual ? (origen ?? "manual") : "simulada", en: new Date().toISOString() },
  };
  return { ...c, referentes: c.referentes!.map((x) => (x.id === ct.id ? nuevo : x)) };
}

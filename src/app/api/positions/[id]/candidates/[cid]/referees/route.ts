// POST /api/positions/:id/candidates/:cid/referees — the reference check (lib/referentes.ts).
// Body: { accion: "preguntar" } to draft the messages, { accion: "aprobar", quitar? } to approve them (their addresses are
// looked up, then they go out by email or to the outbox: lib/correo.ts), { accion: "emails" } to see how that lookup goes,
// { accion: "responder", contactoId, texto? } for a reply (typed, or simulated when texto is empty), or { accion: "actualizar" }
// to pick up the replies referees gave through their own link (lib/testigo.ts), { accion: "reintentar", contactoId } to try a
// failed or outboxed message again, { accion: "email", contactoId, direccion } for an address the recruiter typed, or
// { accion: "llamar", contactoId } to call a referee again. Referees whose number is in our database are called on
// their own, on top of the e-mail (lib/llamada.ts), and every action picks up calls that ended meanwhile. Referees whose
// message never reached them (the demo: redirected or outboxed) answer by themselves, one per request and a while apart
// (lib/auto-replies.ts). Optional { candidato }: the browser's copy, for when this server never saw the candidate (see
// lib/copy.ts). Returns { candidato, perfil }.
import { respuestaPendiente } from "@/lib/auto-replies";
import { empresa } from "@/lib/company";
import { enviarPendientes, ponerEmail, reintentar } from "@/lib/correo";
import { llamarPendientes, seguirLlamadas } from "@/lib/llamada";
import { perfilCompleto, recalcularResultado } from "@/lib/perfil-verificado";
import type { CandidatoPos } from "@/lib/positions";
import { actualizarEmails, aprobarReferentes, buscarEmails, preguntarReferentes, responderReferente } from "@/lib/referentes-servidor";
import { ErrorUsuario, respuestaError } from "@/lib/server";
import { modificar, obtener } from "@/lib/store";
import { baseUrl, conversacionDeContacto, fusionarRespuestas, ponerEnlaces } from "@/lib/testigo";

interface Cuerpo {
  accion?: "preguntar" | "aprobar" | "emails" | "responder" | "actualizar" | "reintentar" | "email" | "llamar";
  /** With "aprobar": drafts the recruiter removed before approving. */
  quitar?: string[];
  contactoId?: string;
  texto?: string | null;
  direccion?: string;
  candidato?: CandidatoPos;
}

export async function POST(request: Request, ctx: RouteContext<"/api/positions/[id]/candidates/[cid]/referees">) {
  const { id, cid } = await ctx.params;
  try {
    const body = (await request.json().catch(() => ({}))) as Cuerpo;
    const pos = await obtener(id);
    if (!pos) throw new ErrorUsuario("That position doesn't exist.", 404);
    const enServidor = pos.candidatos.find((x) => x.id === cid);
    // The browser's copy, plus what referees answered through their link (only the server has that).
    const actual = body.candidato?.id === cid ? fusionarRespuestas(body.candidato, enServidor) : enServidor;
    if (!actual) throw new ErrorUsuario("That candidate doesn't exist.", 404);
    const nombreEmpresa = (await empresa()).nombre;

    let c: CandidatoPos;
    // No approval step: the recruiter doesn't review questions or messages. Asking picks the referees and the
    // invitations go out at once (to the allowed addresses, or to the outbox: lib/correo.ts). "aprobar" stays
    // for drafts left by an earlier version.
    if (body.accion === "preguntar") c = await buscarEmails(aprobarReferentes(await preguntarReferentes(actual, pos, nombreEmpresa)));
    else if (body.accion === "aprobar") c = await buscarEmails(aprobarReferentes(actual, body.quitar));
    else if (body.accion === "emails") c = await actualizarEmails(actual);
    else if (body.accion === "responder" && body.contactoId) c = await responderReferente(actual, body.contactoId, body.texto);
    else if (body.accion === "actualizar") c = actual;
    else if (body.accion === "llamar" && body.contactoId) c = actual;
    else if ((body.accion === "reintentar" || body.accion === "email") && body.contactoId) {
      const ct = actual.referentes?.find((x) => x.id === body.contactoId);
      if (!ct) throw new ErrorUsuario("That message doesn't exist.", 404);
      let nuevo = ct;
      try {
        if (body.accion === "reintentar") nuevo = reintentar(ct);
        else nuevo = ponerEmail(ct, body.direccion ?? "");
      } catch (e) {
        throw new ErrorUsuario((e as Error).message);
      }
      c = { ...actual, referentes: actual.referentes!.map((x) => (x.id === ct.id ? nuevo : x)) };
    }
    else throw new ErrorUsuario("Unknown action.");

    // Approved messages get the referee's own link, then those with an address go out now (or to the outbox);
    // idempotent, so safe after every action.
    c = await enviarPendientes(ponerEnlaces(c, id, baseUrl(new URL(request.url).origin)));
    // Referees we have a number for get a call too; one that ended is read like an answer from the witness page.
    c = await llamarPendientes(c, conversacionDeContacto, { otraVez: body.accion === "llamar" ? body.contactoId : undefined });
    c = await seguirLlamadas(c, (x, contactoId, texto) => responderReferente(x, contactoId, texto, { origen: "testigo" }));
    // Nobody real got the others' messages: their replies come from the records, one at a time.
    const leToca = respuestaPendiente(c);
    if (leToca) {
      try {
        c = await responderReferente(c, leToca.id);
      } catch (error) {
        console.error("Couldn't write a referee's reply; trying again on the next round:", error);
      }
    }

    // Referees' answers move the overall verdict too (list, dashboard, MCP).
    const perfil = (await recalcularResultado(c, pos, nombreEmpresa)) ?? (await perfilCompleto(c, pos, nombreEmpresa));

    // Keep it on the server too (best effort: on Vercel the browser keeps its copy). A candidate only the browser
    // had is added, so the referee's link can find it.
    try {
      await modificar((ps) => {
        const p = ps.find((x) => x.id === id);
        const guardado = p?.candidatos.find((x) => x.id === cid);
        if (guardado) {
          // Keep a reply a referee gave through their link meanwhile.
          const fusionado = fusionarRespuestas(c, guardado);
          guardado.referentes = fusionado.referentes;
          guardado.emails = c.emails ?? null;
          guardado.resultado = c.resultado;
        } else if (p && c.referentes?.some((ct) => ct.estado !== "borrador")) p.candidatos.push(c);
      });
    } catch (error) {
      console.error("Couldn't save the reference check:", error);
    }

    return Response.json({ candidato: c, perfil });
  } catch (e) {
    return respuestaError(e);
  }
}

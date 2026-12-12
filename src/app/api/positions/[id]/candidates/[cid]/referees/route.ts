// POST /api/positions/:id/candidates/:cid/referees — the reference check (lib/referentes.ts).
// Body: { accion: "preguntar" } to draft the messages, { accion: "aprobar", quitar? } to approve them (their addresses are
// looked up, then they go out by email or to the outbox: lib/correo.ts), { accion: "emails" } to see how that lookup goes,
// or { accion: "responder", contactoId, texto? }
// for a reply (typed, or simulated when texto is empty). Optional { candidato }: the browser's copy,
// for when this server never saw the candidate (see lib/copy.ts). Returns { candidato, perfil }.
import { empresa } from "@/lib/company";
import { enviarPendientes } from "@/lib/correo";
import { perfilCompleto } from "@/lib/perfil-verificado";
import type { CandidatoPos } from "@/lib/positions";
import { actualizarEmails, aprobarReferentes, buscarEmails, preguntarReferentes, responderReferente } from "@/lib/referentes-servidor";
import { ErrorUsuario, respuestaError } from "@/lib/server";
import { modificar, obtener } from "@/lib/store";

interface Cuerpo {
  accion?: "preguntar" | "aprobar" | "emails" | "responder";
  /** With "aprobar": drafts the recruiter removed before approving. */
  quitar?: string[];
  contactoId?: string;
  texto?: string | null;
  candidato?: CandidatoPos;
}

export async function POST(request: Request, ctx: RouteContext<"/api/positions/[id]/candidates/[cid]/referees">) {
  const { id, cid } = await ctx.params;
  try {
    const body = (await request.json().catch(() => ({}))) as Cuerpo;
    const pos = await obtener(id);
    if (!pos) throw new ErrorUsuario("That position doesn't exist.", 404);
    const actual = body.candidato?.id === cid ? body.candidato : pos.candidatos.find((x) => x.id === cid);
    if (!actual) throw new ErrorUsuario("That candidate doesn't exist.", 404);
    const nombreEmpresa = (await empresa()).nombre;

    let c: CandidatoPos;
    if (body.accion === "preguntar") c = await preguntarReferentes(actual, pos, nombreEmpresa);
    else if (body.accion === "aprobar") c = await buscarEmails(aprobarReferentes(actual, body.quitar));
    else if (body.accion === "emails") c = await actualizarEmails(actual);
    else if (body.accion === "responder" && body.contactoId) c = await responderReferente(actual, body.contactoId, body.texto);
    else throw new ErrorUsuario("Unknown action.");

    // Approved messages with an address go out now (or to the outbox); idempotent, so safe after every action.
    c = await enviarPendientes(c);

    // Keep it on the server too when it has the candidate (best effort: on Vercel the browser keeps its copy).
    try {
      await modificar((ps) => {
        const enServidor = ps.find((p) => p.id === id)?.candidatos.find((x) => x.id === cid);
        if (enServidor) {
          enServidor.referentes = c.referentes;
          enServidor.emails = c.emails ?? null;
        }
      });
    } catch (error) {
      console.error("Couldn't save the reference check:", error);
    }

    const perfil = await perfilCompleto(c, pos, nombreEmpresa);
    return Response.json({ candidato: c, perfil });
  } catch (e) {
    return respuestaError(e);
  }
}

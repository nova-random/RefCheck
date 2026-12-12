// POST /api/positions/:id/candidates/:cid/check — checks a pending CV, or re-reads it from new
// `texto` / `fichero` (e.g. a scanned PDF the recruiter now pastes as text).
import { empresa } from "@/lib/company";
import { sesionesEnCurso } from "@/lib/agente";
import { arrancarAgente } from "@/lib/perfil-verificado";
import { listar, modificar, obtener } from "@/lib/store";
import { buscar, comprobar, documentoDe, ErrorUsuario, mensajeError, respuestaError } from "@/lib/server";
import { conAntecedentes } from "@/lib/background";

export async function POST(request: Request, ctx: RouteContext<"/api/positions/[id]/candidates/[cid]/check">) {
  const { id, cid } = await ctx.params;
  try {
    const p = await obtener(id);
    const c = p?.candidatos.find((x) => x.id === cid);
    if (!c) throw new ErrorUsuario("That candidate doesn't exist.", 404);
    const ct = request.headers.get("content-type") ?? "";
    const doc = ct.includes("form") ? await documentoDe(await request.formData()) : null;
    if (doc?.url) throw new ErrorUsuario("Upload the CV as a PDF or paste its text.");
    try {
      await comprobar(c, doc ? { texto: doc.texto, pdfBase64: doc.pdfBase64 } : undefined);
      // A new reading of the CV: what the agent and the referees did was about the old one.
      c.agente = null;
      c.emails = null;
      c.referentes = null;
    } catch (e) {
      c.estado = "error";
      c.error = mensajeError(e);
    }
    if (p) await arrancarAgente(c, p, (await empresa()).nombre, sesionesEnCurso(await listar(), cid));
    const guardado = await modificar((ps) => {
      const pos = buscar(ps, id);
      const i = pos.candidatos.findIndex((x) => x.id === cid);
      if (i < 0) throw new ErrorUsuario("That candidate doesn't exist.", 404);
      pos.candidatos[i] = c;
      return c;
    });
    return Response.json({ candidato: conAntecedentes(guardado) }, { status: guardado.estado === "error" ? 422 : 200 });
  } catch (e) {
    return respuestaError(e);
  }
}

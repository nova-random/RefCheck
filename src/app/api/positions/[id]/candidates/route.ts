// POST /api/positions/:id/candidates — adds one candidate and checks the CV right away.
// Multipart: `fichero` (PDF or text) or `texto`; or `personaId` (+ `mentiras=1`) for an example CV from the network.
import { empresa } from "@/lib/company";
import { sesionesEnCurso } from "@/lib/agente";
import { arrancarAgente } from "@/lib/perfil-verificado";
import { listar, modificar, obtener } from "@/lib/store";
import { construirCv } from "@/lib/demo";
import { nuevoId, type CandidatoPos } from "@/lib/positions";
import { buscar, comprobar, documentoDe, ErrorUsuario, mensajeError, respuestaError } from "@/lib/server";
import { conAntecedentes } from "@/lib/background";
import { duplicadoDe, huellaDe } from "@/lib/dedup";

export async function POST(request: Request, ctx: RouteContext<"/api/positions/[id]/candidates">) {
  const { id } = await ctx.params;
  try {
    const form = await request.formData();
    const personaId = (form.get("personaId") as string | null)?.trim() || null;
    const c: CandidatoPos = {
      id: nuevoId(),
      nombre: "",
      titular: null,
      ciudad: null,
      personaId,
      fuente: "texto",
      fichero: null,
      estado: "comprobando",
      error: null,
      claims: null,
      resultado: null,
      texto: null,
      mentiras: null,
      autorizacion: "no",
      creado: new Date().toISOString(),
    };

    let cv: { texto?: string; pdfBase64?: string } | undefined;
    if (personaId) {
      const demo = construirCv(personaId, form.get("mentiras") === "1");
      if (!demo) throw new ErrorUsuario("That person isn't in the network.");
      Object.assign(c, { fuente: "ejemplo", claims: demo.claims, nombre: demo.claims.nombre, mentiras: demo.mentiras.length ? demo.mentiras : null });
    } else {
      const doc = await documentoDe(form);
      if (!doc || doc.url) throw new ErrorUsuario("Upload a CV as a PDF or paste its text.");
      c.fuente = doc.pdfBase64 ? "pdf" : "texto";
      c.fichero = doc.nombre === "Pasted text" ? null : doc.nombre;
      c.nombre = c.fichero ?? "Pasted CV";
      cv = { texto: doc.texto, pdfBase64: doc.pdfBase64 };
      c.huella = huellaDe(cv);
    }

    // Already in this position (the same file or text, the same person of the network): not added again,
    // and no Claude call spent on it.
    const antes = duplicadoDe((await obtener(id))?.candidatos ?? [], c);
    if (antes) return Response.json({ candidato: conAntecedentes(antes), duplicado: true });

    await modificar((ps) => {
      buscar(ps, id).candidatos.unshift(c);
    });
    try {
      await comprobar(c, cv);
    } catch (e) {
      c.estado = "error";
      c.error = mensajeError(e);
    }
    const pos = await obtener(id);
    // Once read, the same person with another version of their CV is caught too: the new one is dropped.
    const mismo = pos ? duplicadoDe(pos.candidatos, c) : null;
    if (mismo) {
      await modificar((ps) => {
        const p = buscar(ps, id);
        p.candidatos = p.candidatos.filter((x) => x.id !== c.id);
      });
      return Response.json({ candidato: conAntecedentes(mismo), duplicado: true });
    }
    if (pos) await arrancarAgente(c, pos, (await empresa()).nombre, sesionesEnCurso(await listar(), c.id));
    const guardado = await modificar((ps) => {
      const p = buscar(ps, id);
      const i = p.candidatos.findIndex((x) => x.id === c.id);
      if (i >= 0) p.candidatos[i] = c;
      return c;
    });
    return Response.json({ candidato: conAntecedentes(guardado) }, { status: guardado.estado === "error" ? 422 : 200 });
  } catch (e) {
    return respuestaError(e);
  }
}

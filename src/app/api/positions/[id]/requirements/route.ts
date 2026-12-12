// POST /api/positions/:id/requirements — multipart: `fichero` (PDF or text), `texto` or `url`.
// With none of them, reads the position's own description. Claude updates the requirements that decide
// what to validate first; the document's name is kept on the position.
import { modificar, obtener } from "@/lib/store";
import { hayClave, leerOferta } from "@/lib/claude";
import { nuevoId } from "@/lib/positions";
import { buscar, documentoDe, ErrorUsuario, respuestaError } from "@/lib/server";
import { posicionConAntecedentes } from "@/lib/background";

export async function POST(request: Request, ctx: RouteContext<"/api/positions/[id]/requirements">) {
  const { id } = await ctx.params;
  try {
    const actual = await obtener(id);
    if (!actual) throw new ErrorUsuario("That position doesn't exist.", 404);
    if (!hayClave()) throw new ErrorUsuario("ANTHROPIC_API_KEY is missing from .env.local, so documents can't be read.", 503);
    const doc = await documentoDe(await request.formData());
    const propia = !doc;
    if (propia && !actual.descripcion) throw new ErrorUsuario("Upload the posting or a document for this position.");

    await modificar((ps) => {
      buscar(ps, id).requisitosEstado = "leyendo";
    });
    try {
      const leida = await leerOferta({
        texto: propia ? `${actual.titulo}\n\n${actual.descripcion}` : doc!.texto,
        pdfBase64: doc?.pdfBase64,
        previos:
          !propia && actual.requisitos.length
            ? { titulo: actual.titulo, requisitos: actual.requisitos.map((r) => ({ texto: r.texto, palabras: r.palabras, anos_minimos: r.anos_minimos, critico: r.critico })) }
            : undefined,
      });
      const posicion = await modificar((ps) => {
        const p = buscar(ps, id);
        p.requisitos = leida.requisitos.map((r) => ({ ...r, id: nuevoId() }));
        p.requisitosEstado = "listo";
        p.enfoque = leida.enfoque;
        if (!p.departamento && leida.departamento) p.departamento = leida.departamento;
        if (!p.ubicacion && leida.ubicacion) p.ubicacion = leida.ubicacion;
        if (!p.descripcion) p.descripcion = leida.resumen;
        if (doc && !p.documentos.includes(doc.nombre)) p.documentos.push(doc.nombre);
        return p;
      });
      return Response.json({ posicion: posicionConAntecedentes(posicion) });
    } catch (e) {
      await modificar((ps) => {
        const p = ps.find((x) => x.id === id);
        if (p) p.requisitosEstado = p.requisitos.length ? "listo" : "error";
      });
      throw e;
    }
  } catch (e) {
    return respuestaError(e);
  }
}

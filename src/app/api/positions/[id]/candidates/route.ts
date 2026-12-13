// POST /api/positions/:id/candidates — adds one candidate and checks the CV right after.
// Multipart: `fichero` (PDF or text) or `texto`; or `personaId` (+ `mentiras=1`) for an example CV from the network.
// It answers as soon as the candidate is saved ("comprobando"): reading the CV, checking it and starting the
// agent go on after the response, so the recruiter lands on the profile at once and watches it fill in.
// `?esperar=1` waits for all of it and answers with the checked candidate (the MCP tool, which reports the result).
import { empresa } from "@/lib/company";
import { despues, leerYComprobar } from "@/lib/lectura";
import { modificar, obtener } from "@/lib/store";
import { construirCv } from "@/lib/demo";
import { nuevoId, type CandidatoPos } from "@/lib/positions";
import { buscar, comprobar, documentoDe, ErrorUsuario, respuestaError } from "@/lib/server";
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
    const nombreEmpresa = (await empresa()).nombre;
    if (new URL(request.url).searchParams.get("esperar") === "1") {
      const { candidato, duplicado } = await leerYComprobar(id, c, () => comprobar(c, cv), nombreEmpresa);
      if (duplicado) return Response.json({ candidato: conAntecedentes(candidato), duplicado: true });
      return Response.json({ candidato: conAntecedentes(candidato) }, { status: candidato.estado === "error" ? 422 : 200 });
    }
    despues(() => leerYComprobar(id, c, () => comprobar(c, cv), nombreEmpresa));
    return Response.json({ candidato: c });
  } catch (e) {
    return respuestaError(e);
  }
}


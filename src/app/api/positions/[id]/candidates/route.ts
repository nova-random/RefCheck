// POST /api/positions/:id/candidates — adds one candidate and checks the CV right after.
// Multipart: `fichero` (PDF or text) or `texto`; or `personaId` (+ `mentiras=1`) for an example CV from the network.
// It answers as soon as the candidate is saved ("comprobando"): reading the CV, checking it and starting the
// agent go on after the response, so the recruiter lands on the profile at once and watches it fill in.
// `?esperar=1` waits for all of it and answers with the checked candidate (the MCP tool, which reports the result).
import { after } from "next/server";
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
    const nombreEmpresa = (await empresa()).nombre;
    if (new URL(request.url).searchParams.get("esperar") === "1") {
      const { candidato, duplicado } = await leerYComprobar(id, c, cv, nombreEmpresa);
      if (duplicado) return Response.json({ candidato: conAntecedentes(candidato), duplicado: true });
      return Response.json({ candidato: conAntecedentes(candidato) }, { status: candidato.estado === "error" ? 422 : 200 });
    }
    const trabajo = () => leerYComprobar(id, c, cv, nombreEmpresa).catch((e) => console.error("Checking the CV in the background failed:", e));
    try {
      after(trabajo);
    } catch {
      void trabajo();
    }
    return Response.json({ candidato: c });
  } catch (e) {
    return respuestaError(e);
  }
}

// Each CV read is one Claude call: a few at a time, the rest wait their turn (several CVs uploaded at once).
const A_LA_VEZ = 3;
let enCurso = 0;
const turno: (() => void)[] = [];
async function porTurno<T>(f: () => Promise<T>): Promise<T> {
  if (enCurso >= A_LA_VEZ) await new Promise<void>((r) => turno.push(r));
  enCurso++;
  try {
    return await f();
  } finally {
    enCurso--;
    turno.shift()?.();
  }
}

/** Reads the CV, checks it and starts the agent; saved at the end, or with the error that stopped it. */
async function leerYComprobar(
  id: string,
  c: CandidatoPos,
  cv: { texto?: string; pdfBase64?: string } | undefined,
  nombreEmpresa: string,
): Promise<{ candidato: CandidatoPos; duplicado?: boolean }> {
  try {
    await porTurno(() => comprobar(c, cv));
  } catch (e) {
    c.estado = "error";
    c.error = mensajeError(e);
  }
  const pos = await obtener(id);
  // Removed meanwhile (the recruiter deleted it): nothing to save.
  if (!pos?.candidatos.some((x) => x.id === c.id)) return { candidato: c };
  // Once read, the same person with another version of their CV is caught too: the new one is dropped,
  // and its profile (open while it was read) takes the recruiter to the existing one.
  const mismo = c.estado === "error" ? null : duplicadoDe(pos.candidatos.filter((x) => x.id !== c.id), c);
  if (mismo) {
    await modificar((ps) => {
      const p = buscar(ps, id);
      p.candidatos = p.candidatos.filter((x) => x.id !== c.id);
    });
    return { candidato: mismo, duplicado: true };
  }
  if (c.estado !== "error") await arrancarAgente(c, pos, nombreEmpresa, sesionesEnCurso(await listar(), c.id));
  const candidato = await modificar((ps) => {
    const p = buscar(ps, id);
    const i = p.candidatos.findIndex((x) => x.id === c.id);
    if (i >= 0) p.candidatos[i] = c;
    return c;
  });
  return { candidato };
}

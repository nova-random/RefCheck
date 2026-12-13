// GET  /api/positions/:id/ats                 → the connectors, which ones have a key and which the company uses
// GET  /api/positions/:id/ats?plataforma=x    → that ATS's applicants for the position (real or simulated)
// POST /api/positions/:id/ats {plataforma, ids} → brings those applicants in; their CVs are read and checked
//      after the response (lib/lectura.ts), so one applicant opens its profile at once and is read there.
import { obtener, modificar } from "@/lib/store";
import { bandeja, comoActivar, conector, leerDeAts, listaConectores, nuevoDeAts, usadas } from "@/lib/ats";
import { empresa } from "@/lib/company";
import { despues, leerYComprobar } from "@/lib/lectura";
import { duplicadoDe } from "@/lib/dedup";
import type { CandidatoPos, Posicion } from "@/lib/positions";
import { buscar, ErrorUsuario, respuestaError } from "@/lib/server";

async function posicion(id: string) {
  const p = await obtener(id);
  if (!p) throw new ErrorUsuario("That position doesn't exist.", 404);
  return p;
}

/** Platforms the company doesn't use are listed but can't be opened. */
async function usada(pos: Posicion, plataforma: string) {
  const emp = await empresa();
  if (!usadas(pos, emp).has(plataforma))
  {
    const c = conector(plataforma);
    throw new ErrorUsuario(`${emp.nombre} doesn't use ${c.nombre}. ${comoActivar(c)}`);
  }
}

export async function GET(request: Request, ctx: RouteContext<"/api/positions/[id]/ats">) {
  const { id } = await ctx.params;
  try {
    const plataforma = new URL(request.url).searchParams.get("plataforma");
    const pos = await posicion(id);
    if (!plataforma) {
      const emp = await empresa();
      return Response.json({ empresa: emp.nombre, conectores: listaConectores(pos, emp) });
    }
    await usada(pos, plataforma);
    return Response.json(await bandeja(pos, plataforma));
  } catch (e) {
    return respuestaError(e);
  }
}

export async function POST(request: Request, ctx: RouteContext<"/api/positions/[id]/ats">) {
  const { id } = await ctx.params;
  try {
    const { plataforma, ids } = (await request.json()) as { plataforma?: string; ids?: string[] };
    if (!plataforma || !Array.isArray(ids) || !ids.length) throw new ErrorUsuario("Choose at least one applicant.");
    const pos = await posicion(id);
    await usada(pos, plataforma);
    const b = await bandeja(pos, plataforma);
    const elegidos = b.inscritos.filter((i) => ids.includes(i.externalId));
    if (!elegidos.length) throw new ErrorUsuario("Those applicants are already in this position.");
    const con = conector(plataforma);
    const traidos = elegidos.map((i) => ({ i, c: nuevoDeAts(i, con, b.modo === "simulado") }));
    // Someone already in the position (uploaded by hand, or from another platform) isn't added twice.
    const nuevos: typeof traidos = [];
    for (const t of traidos) if (!duplicadoDe([...pos.candidatos, ...nuevos.map((n) => n.c)], t.c)) nuevos.push(t);
    const candidatos: CandidatoPos[] = nuevos.map((n) => n.c);
    const repetidos = traidos.length - candidatos.length;
    await modificar((ps) => {
      buscar(ps, id).candidatos.unshift(...candidatos);
    });
    // Same as an upload: read, then the verification agent starts (or queues) and the verdict comes from the full profile.
    const nombreEmpresa = (await empresa()).nombre;
    for (const { i, c } of nuevos) despues(() => leerYComprobar(id, c, () => leerDeAts(c, i, con), nombreEmpresa));
    return Response.json({ candidatos, repetidos });
  } catch (e) {
    return respuestaError(e);
  }
}

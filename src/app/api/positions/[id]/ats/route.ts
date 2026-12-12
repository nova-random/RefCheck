// GET  /api/positions/:id/ats                 → the connectors, which ones have a key and which the company uses
// GET  /api/positions/:id/ats?plataforma=x    → that ATS's applicants for the position (real or simulated)
// POST /api/positions/:id/ats {plataforma, ids} → brings those applicants in and checks their CVs
import { listar, obtener, modificar } from "@/lib/store";
import { sesionesEnCurso } from "@/lib/agente";
import { bandeja, comoActivar, conector, listaConectores, traer, usadas } from "@/lib/ats";
import { empresa } from "@/lib/company";
import { arrancarAgente } from "@/lib/perfil-verificado";
import type { Posicion } from "@/lib/positions";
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
    const candidatos = await Promise.all(elegidos.map((i) => traer(i, con, b.modo === "simulado")));
    // Same as an upload: the verification agent starts (or queues) and the verdict comes from the full profile.
    const nombreEmpresa = (await empresa()).nombre;
    let enCurso = sesionesEnCurso(await listar());
    for (const c of candidatos) {
      await arrancarAgente(c, pos, nombreEmpresa, enCurso);
      if (c.agente?.estado === "corriendo") enCurso++;
    }
    await modificar((ps) => {
      buscar(ps, id).candidatos.unshift(...candidatos);
    });
    return Response.json({ candidatos });
  } catch (e) {
    return respuestaError(e);
  }
}

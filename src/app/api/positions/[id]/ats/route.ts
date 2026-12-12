// GET  /api/positions/:id/ats                 → the ATS connectors and which ones have a key
// GET  /api/positions/:id/ats?plataforma=x    → that ATS's applicants for the position (real or simulated)
// POST /api/positions/:id/ats {plataforma, ids} → brings those applicants in and checks their CVs
import { obtener, modificar } from "@/lib/store";
import { bandeja, conector, listaConectores, traer } from "@/lib/ats";
import { buscar, ErrorUsuario, respuestaError } from "@/lib/server";

async function posicion(id: string) {
  const p = await obtener(id);
  if (!p) throw new ErrorUsuario("Esa posición no existe.", 404);
  return p;
}

export async function GET(request: Request, ctx: RouteContext<"/api/positions/[id]/ats">) {
  const { id } = await ctx.params;
  try {
    const plataforma = new URL(request.url).searchParams.get("plataforma");
    if (!plataforma) return Response.json({ conectores: listaConectores() });
    return Response.json(await bandeja(await posicion(id), plataforma));
  } catch (e) {
    return respuestaError(e);
  }
}

export async function POST(request: Request, ctx: RouteContext<"/api/positions/[id]/ats">) {
  const { id } = await ctx.params;
  try {
    const { plataforma, ids } = (await request.json()) as { plataforma?: string; ids?: string[] };
    if (!plataforma || !Array.isArray(ids) || !ids.length) throw new ErrorUsuario("Elige al menos un inscrito.");
    const b = await bandeja(await posicion(id), plataforma);
    const elegidos = b.inscritos.filter((i) => ids.includes(i.externalId));
    if (!elegidos.length) throw new ErrorUsuario("Esos inscritos ya están en la posición.");
    const con = conector(plataforma);
    const candidatos = await Promise.all(elegidos.map((i) => traer(i, con, b.modo === "simulado")));
    await modificar((ps) => {
      buscar(ps, id).candidatos.unshift(...candidatos);
    });
    return Response.json({ candidatos });
  } catch (e) {
    return respuestaError(e);
  }
}

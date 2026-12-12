// GET    /api/posiciones/:id
// PATCH  /api/posiciones/:id — { titulo?, departamento?, ubicacion?, requisitos? }
// DELETE /api/posiciones/:id
import { modificar, obtener } from "@/lib/almacen";
import { nuevoId, type Requisito } from "@/lib/posiciones";
import { buscar, ErrorUsuario, respuestaError } from "@/lib/servidor";

export async function GET(_req: Request, ctx: RouteContext<"/api/posiciones/[id]">) {
  const { id } = await ctx.params;
  const p = await obtener(id);
  if (!p) return Response.json({ error: "Esa posición no existe." }, { status: 404 });
  return Response.json({ posicion: p });
}

export async function PATCH(request: Request, ctx: RouteContext<"/api/posiciones/[id]">) {
  const { id } = await ctx.params;
  try {
    const body = (await request.json()) as {
      titulo?: string;
      departamento?: string | null;
      ubicacion?: string | null;
      requisitos?: (Omit<Requisito, "id"> & { id?: string })[];
    };
    const posicion = await modificar((ps) => {
      const p = buscar(ps, id);
      if (body.titulo !== undefined) {
        if (!body.titulo.trim()) throw new ErrorUsuario("Falta el nombre del puesto.");
        p.titulo = body.titulo.trim();
      }
      if (body.departamento !== undefined) p.departamento = body.departamento?.trim() || null;
      if (body.ubicacion !== undefined) p.ubicacion = body.ubicacion?.trim() || null;
      if (body.requisitos) {
        p.requisitos = body.requisitos
          .filter((r) => r.texto?.trim())
          .map((r) => ({
            id: r.id ?? nuevoId(),
            texto: r.texto.trim(),
            palabras: (r.palabras ?? []).map((x) => x.trim()).filter(Boolean),
            anos_minimos: r.anos_minimos ?? null,
            critico: Boolean(r.critico),
          }));
        p.requisitosEstado = "listo";
      }
      return p;
    });
    return Response.json({ posicion });
  } catch (e) {
    return respuestaError(e);
  }
}

export async function DELETE(_req: Request, ctx: RouteContext<"/api/posiciones/[id]">) {
  const { id } = await ctx.params;
  try {
    await modificar((ps) => {
      ps.splice(ps.indexOf(buscar(ps, id)), 1);
    });
    return Response.json({ ok: true });
  } catch (e) {
    return respuestaError(e);
  }
}

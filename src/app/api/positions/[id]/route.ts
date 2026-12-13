// GET    /api/positions/:id
// PATCH  /api/positions/:id — { titulo?, departamento?, ubicacion?, requisitos? }
// DELETE /api/positions/:id
import { almacenCompartido } from "@/lib/kv";
import { modificar, obtener } from "@/lib/store";
import { nuevoId, type Requisito } from "@/lib/positions";
import { buscar, ErrorUsuario, respuestaError } from "@/lib/server";
import { posicionConAntecedentes } from "@/lib/background";

export async function GET(_req: Request, ctx: RouteContext<"/api/positions/[id]">) {
  const { id } = await ctx.params;
  const p = await obtener(id);
  if (!p) return Response.json({ error: "That position doesn't exist." }, { status: 404 });
  return Response.json({ posicion: posicionConAntecedentes(p), compartido: almacenCompartido });
}

export async function PATCH(request: Request, ctx: RouteContext<"/api/positions/[id]">) {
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
        if (!body.titulo.trim()) throw new ErrorUsuario("The job title is missing.");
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
    return Response.json({ posicion: posicionConAntecedentes(posicion) });
  } catch (e) {
    return respuestaError(e);
  }
}

export async function DELETE(_req: Request, ctx: RouteContext<"/api/positions/[id]">) {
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

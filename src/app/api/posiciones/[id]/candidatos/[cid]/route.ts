// PATCH  /api/posiciones/:id/candidatos/:cid — { autorizacion: "no" | "pedida" | "si" }
// DELETE /api/posiciones/:id/candidatos/:cid
import { modificar } from "@/lib/almacen";
import { buscar, ErrorUsuario, respuestaError } from "@/lib/servidor";

const VALIDAS = ["no", "pedida", "si"] as const;

export async function PATCH(request: Request, ctx: RouteContext<"/api/posiciones/[id]/candidatos/[cid]">) {
  const { id, cid } = await ctx.params;
  try {
    const body = (await request.json()) as { autorizacion?: (typeof VALIDAS)[number] };
    const candidato = await modificar((ps) => {
      const c = buscar(ps, id).candidatos.find((x) => x.id === cid);
      if (!c) throw new ErrorUsuario("Ese candidato no existe.", 404);
      if (body.autorizacion) {
        if (!VALIDAS.includes(body.autorizacion)) throw new ErrorUsuario("Estado de autorización no válido.");
        c.autorizacion = body.autorizacion;
      }
      return c;
    });
    return Response.json({ candidato });
  } catch (e) {
    return respuestaError(e);
  }
}

export async function DELETE(_req: Request, ctx: RouteContext<"/api/posiciones/[id]/candidatos/[cid]">) {
  const { id, cid } = await ctx.params;
  try {
    await modificar((ps) => {
      const p = buscar(ps, id);
      p.candidatos = p.candidatos.filter((x) => x.id !== cid);
    });
    return Response.json({ ok: true });
  } catch (e) {
    return respuestaError(e);
  }
}

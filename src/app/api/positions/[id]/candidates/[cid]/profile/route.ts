// POST /api/positions/:id/candidates/:cid/profile — builds a candidate's profile from the copy the
// browser kept (body: { candidato }), for when this server never saw that candidate (see lib/copy.ts).
import { empresa } from "@/lib/company";
import { perfilDe } from "@/lib/profile";
import { evaluadosDe } from "@/lib/perfil-verificado";
import type { CandidatoPos } from "@/lib/positions";
import { obtener } from "@/lib/store";

export async function POST(request: Request, ctx: RouteContext<"/api/positions/[id]/candidates/[cid]/profile">) {
  const { id, cid } = await ctx.params;
  const pos = await obtener(id);
  if (!pos) return Response.json({ error: "That position doesn't exist." }, { status: 404 });
  const { candidato } = (await request.json().catch(() => ({}))) as { candidato?: CandidatoPos };
  if (!candidato || candidato.id !== cid) return Response.json({ error: "That candidate doesn't exist." }, { status: 404 });
  const perfil = perfilDe(candidato, pos, (await empresa()).nombre, await evaluadosDe(candidato));
  if (!perfil) return Response.json({ error: candidato.error ?? "This CV hasn't been checked yet." }, { status: 409 });
  return Response.json({ perfil, titulo: pos.titulo });
}

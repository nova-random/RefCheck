// POST /api/positions/:id/candidates/:cid/agente — the verification agent (lib/agente.ts).
// First call: starts a session with the claims the data couldn't settle, or queues it while MAX_SESIONES
// others run (later calls start it when a slot frees up). Later calls: read how it's
// going; when it's done, its verdicts are laid over the profile. The profile page calls this on its
// own as soon as it opens and keeps calling while the agent works.
// Optional body { candidato }: the browser's copy, for when this server never saw the candidate.
// Returns { candidato, perfil }.
import { empresa } from "@/lib/company";
import { consultarAgente, iniciarAgente, puedeAgente, sesionesEnCurso } from "@/lib/agente";
import { perfilCompleto, recalcularResultado } from "@/lib/perfil-verificado";
import type { CandidatoPos } from "@/lib/positions";
import { ErrorUsuario, respuestaError } from "@/lib/server";
import { listar, modificar, obtener } from "@/lib/store";

export async function POST(request: Request, ctx: RouteContext<"/api/positions/[id]/candidates/[cid]/agente">) {
  const { id, cid } = await ctx.params;
  try {
    const body = (await request.json().catch(() => ({}))) as { candidato?: CandidatoPos };
    const pos = await obtener(id);
    if (!pos) throw new ErrorUsuario("That position doesn't exist.", 404);
    const enServidor = pos.candidatos.find((x) => x.id === cid);
    const actual = enServidor ?? (body.candidato?.id === cid ? body.candidato : undefined);
    if (!actual) throw new ErrorUsuario("That candidate doesn't exist.", 404);
    // The browser may have a newer agent state than this server (Vercel without shared storage).
    const c: CandidatoPos = { ...actual, agente: actual.agente ?? body.candidato?.agente ?? null };
    if (!puedeAgente(c)) throw new ErrorUsuario("The verification agent isn't set up (AGENTE_ID, AGENTE_ENV_ID).", 503);
    const nombreEmpresa = (await empresa()).nombre;

    if (!c.agente || c.agente.estado === "en_cola") {
      // Queued or not started: start it now if a slot is free (MAX_SESIONES), else it stays in the queue.
      const perfil = await perfilCompleto(c, pos, nombreEmpresa);
      if (!perfil) throw new ErrorUsuario("This CV hasn't been checked yet.", 409);
      c.agente = await iniciarAgente(c, pos, perfil, sesionesEnCurso(await listar(), cid));
    } else {
      c.agente = await consultarAgente(c.agente);
    }

    // The overall verdict follows what the agent found, so the list and the dashboard see it too.
    const perfil = (await recalcularResultado(c, pos, nombreEmpresa)) ?? (await perfilCompleto(c, pos, nombreEmpresa));

    try {
      await modificar((ps) => {
        const x = ps.find((p) => p.id === id)?.candidatos.find((y) => y.id === cid);
        if (x) {
          x.agente = c.agente;
          x.resultado = c.resultado;
        }
      });
    } catch (error) {
      console.error("Couldn't save the agent's state:", error);
    }

    return Response.json({ candidato: c, perfil });
  } catch (e) {
    return respuestaError(e);
  }
}

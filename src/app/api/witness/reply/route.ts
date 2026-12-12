// POST /api/witness/reply — JSON { token, texto, porPregunta? }: the referee's answers from their own page (chat or
// voice), read like any reply and saved on the server (lib/testigo.ts). Public: the referee has no account; the
// signed token is what says which message it answers. Returns { lectura: [{ clasificacion, cita }] }, one per question.
import { respuestaError } from "@/lib/server";
import { guardarRespuestaTestigo } from "@/lib/testigo";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as { token?: unknown; texto?: unknown; porPregunta?: unknown };
    const token = typeof body.token === "string" ? body.token : "";
    const texto = typeof body.texto === "string" ? body.texto : "";
    const porPregunta = Array.isArray(body.porPregunta) ? body.porPregunta.map((x) => (typeof x === "string" ? x : null)) : undefined;
    return Response.json({ lectura: await guardarRespuestaTestigo(token, { texto, porPregunta }) });
  } catch (e) {
    return respuestaError(e);
  }
}

// POST /api/informe — JSON { claims, resultado }: Claude's summary, interview questions and referee message.
import Anthropic from "@anthropic-ai/sdk";
import { hayClave, redactarInforme } from "@/lib/claude";
import type { CvClaims, ResultadoCheck } from "@/lib/types";

export async function POST(request: Request) {
  if (!hayClave()) return Response.json({ error: "Sin ANTHROPIC_API_KEY no hay informe de Claude." }, { status: 503 });
  const { claims, resultado } = (await request.json()) as { claims: CvClaims; resultado: ResultadoCheck };
  try {
    return Response.json(await redactarInforme(claims, resultado));
  } catch (error) {
    if (error instanceof Anthropic.APIError)
      return Response.json({ error: `Error de la API de Claude (${error.status}).` }, { status: 502 });
    return Response.json({ error: (error as Error).message }, { status: 500 });
  }
}

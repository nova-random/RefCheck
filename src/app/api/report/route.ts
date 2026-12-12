// POST /api/report — JSON { claims, resultado }: Claude's summary, interview questions and referee message.
import Anthropic from "@anthropic-ai/sdk";
import { hayClave, redactarInforme } from "@/lib/claude";
import type { CvClaims, ResultadoCheck } from "@/lib/types";

export async function POST(request: Request) {
  if (!hayClave()) return Response.json({ error: "Without ANTHROPIC_API_KEY there's no report from Claude." }, { status: 503 });
  const { claims, resultado } = (await request.json()) as { claims: CvClaims; resultado: ResultadoCheck };
  try {
    return Response.json(await redactarInforme(claims, resultado));
  } catch (error) {
    if (error instanceof Anthropic.APIError)
      return Response.json({ error: `Claude API error (${error.status}).` }, { status: 502 });
    return Response.json({ error: (error as Error).message }, { status: 500 });
  }
}

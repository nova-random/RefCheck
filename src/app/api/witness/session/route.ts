// POST /api/witness/session — JSON { token }: opens a voice conversation for the witness behind that e-mail link.
// Returns the signed URL and the facts the agent needs (who is asked, about whom, which CV line).
// Public: the witness has no account. The token is what identifies the conversation.
import { conversacionDe } from "@/lib/candidate-area";
import { hayVoz, urlFirmada } from "@/lib/elevenlabs";

export async function POST(request: Request) {
  try {
    if (!hayVoz) return Response.json({ error: "The voice agent isn't set up on this server." }, { status: 503 });
    const { token } = (await request.json().catch(() => ({}))) as { token?: unknown };
    if (typeof token !== "string" || !/^[A-Za-z0-9_-]{1,80}$/.test(token)) return Response.json({ error: "This link is not valid." }, { status: 400 });
    const c = await conversacionDe(token);
    return Response.json({
      signedUrl: await urlFirmada(),
      // Names must match the {{variables}} of the agent's prompt (scripts/elevenlabs-agente.ts).
      variables: { testigo: c.testigo, candidato: c.candidato, empresa: c.empresa, puesto: c.puesto, fechas: c.fechas, coincidencia: c.coincidencia },
    });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 502 });
  }
}

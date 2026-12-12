// POST /api/witness/session — JSON { token }: opens a voice conversation for the witness behind that e-mail link.
// Returns the signed URL and the facts the agent needs (who is asked, about whom, which CV line, which questions).
// Public: the witness has no account. Only a signed link (lib/testigo.ts) or the "demo" token opens a call, so
// nobody can spend the voice credits with made-up links.
import { hayVoz, urlFirmada } from "@/lib/elevenlabs";
import { conversacionTestigo, leerToken } from "@/lib/testigo";
import { variablesTestigo } from "@/lib/variables-testigo";

export async function POST(request: Request) {
  try {
    if (!hayVoz) return Response.json({ error: "The voice agent isn't set up on this server." }, { status: 503 });
    const { token, idioma: pedido } = (await request.json().catch(() => ({}))) as { token?: unknown; idioma?: unknown };
    if (typeof token !== "string" || (token !== "demo" && !leerToken(token))) return Response.json({ error: "This link is not valid." }, { status: 400 });
    const c = await conversacionTestigo(token);
    if (!c) return Response.json({ error: "This link is no longer valid." }, { status: 404 });
    if (c.respondida) return Response.json({ error: "These answers were already sent. Thank you!" }, { status: 409 });
    const { idioma, variables } = variablesTestigo(c, typeof pedido === "string" ? pedido : null);
    // Names must match the {{variables}} of the agent's prompt (scripts/elevenlabs-agente.ts).
    return Response.json({ signedUrl: await urlFirmada(), idioma, variables });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 502 });
  }
}

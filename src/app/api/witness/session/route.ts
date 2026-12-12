// POST /api/witness/session — JSON { token }: opens a voice conversation for the witness behind that e-mail link.
// Returns the signed URL and the facts the agent needs (who is asked, about whom, which CV line, which questions).
// Public: the witness has no account. Only a signed link (lib/testigo.ts) or the "demo" token opens a call, so
// nobody can spend the voice credits with made-up links.
import { hayVoz, urlFirmada } from "@/lib/elevenlabs";
import { IDIOMAS, idiomaDe, saludo } from "@/lib/idiomas";
import { conversacionTestigo, leerToken } from "@/lib/testigo";

export async function POST(request: Request) {
  try {
    if (!hayVoz) return Response.json({ error: "The voice agent isn't set up on this server." }, { status: 503 });
    const { token, idioma: pedido } = (await request.json().catch(() => ({}))) as { token?: unknown; idioma?: unknown };
    if (typeof token !== "string" || (token !== "demo" && !leerToken(token))) return Response.json({ error: "This link is not valid." }, { status: 400 });
    const c = await conversacionTestigo(token);
    if (!c) return Response.json({ error: "This link is no longer valid." }, { status: 404 });
    if (c.respondida) return Response.json({ error: "These answers were already sent. Thank you!" }, { status: 409 });
    const nombre = c.candidato.split(" ")[0];
    // The language of the call: the one chosen on the page, else the referee's own, else Spanish.
    const idioma = idiomaDe(typeof pedido === "string" ? pedido : null) ?? idiomaDe(c.idioma) ?? "es";
    const preguntas = c.preguntas ?? [
      `Did you work with ${nombre} at ${c.empresa}, and how closely?`,
      `The CV says "${c.puesto}" at ${c.empresa}, ${c.fechas}. Do the job title and the dates match what you remember? If not, what were they?`,
      `In a sentence or two, what did ${nombre} do day to day? They may skip it.`,
    ];
    return Response.json({
      signedUrl: await urlFirmada(),
      // Names must match the {{variables}} of the agent's prompt (scripts/elevenlabs-agente.ts).
      idioma,
      variables: {
        idioma_nombre: IDIOMAS.find((i) => i.id === idioma)!.enIngles,
        saludo: saludo(idioma, c.testigo, c.candidato, c.empresa),
        testigo: c.testigo,
        candidato: c.candidato,
        empresa: c.empresa,
        puesto: c.puesto,
        fechas: c.fechas,
        coincidencia: c.coincidencia,
        // What the agent has to verify with questions of its own. It never reads these out.
        afirmaciones: (c.afirmaciones ?? [`Job title: ${c.puesto}`, `Dates: ${c.fechas}`, `Worked there: at ${c.empresa}`]).map((a, k) => `${k + 1}. ${a}`).join("\n"),
        preguntas: preguntas.map((p, k) => `${k + 1}. ${p}`).join("\n"),
        n_preguntas: String(preguntas.length),
        // Only say the candidate agreed when they did.
        contexto: c.consentimiento
          ? `${c.candidato} is applying for a job and has agreed to this check.`
          : `The hiring team of a company would like to hear how ${c.testigo} remembers working with ${c.candidato}.`,
      },
    });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 502 });
  }
}

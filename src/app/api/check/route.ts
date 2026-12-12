// POST /api/check — multipart form: `cv` (PDF or .txt file) or `texto`, optional `personaId`.
// Optional `claims` (JSON) skips the Claude extraction: used by the demo CVs when there is no API key.
import Anthropic from "@anthropic-ai/sdk";
import { verificar } from "@/lib/checks";
import { extraerClaims, hayClave } from "@/lib/claude";
import type { CvClaims } from "@/lib/types";

export async function POST(request: Request) {
  const form = await request.formData();
  const fichero = form.get("cv");
  const texto = (form.get("texto") as string | null)?.trim() || "";
  const personaId = (form.get("personaId") as string | null) || null;
  const claimsDemo = form.get("claims") as string | null;

  try {
    let claims: CvClaims;
    let extraccion: "claude" | "demo";
    if (hayClave() && (fichero instanceof File || texto)) {
      let pdfBase64: string | undefined;
      let cvTexto = texto;
      if (fichero instanceof File && fichero.size > 0) {
        const bytes = Buffer.from(await fichero.arrayBuffer());
        if (fichero.type === "application/pdf" || fichero.name.toLowerCase().endsWith(".pdf")) {
          pdfBase64 = bytes.toString("base64");
        } else {
          cvTexto = bytes.toString("utf8");
        }
      }
      claims = await extraerClaims({ texto: cvTexto || undefined, pdfBase64 });
      extraccion = "claude";
    } else if (claimsDemo) {
      claims = JSON.parse(claimsDemo) as CvClaims;
      extraccion = "demo";
    } else if (!hayClave()) {
      return Response.json(
        { error: "ANTHROPIC_API_KEY is missing from .env.local. Without a key, only sample CVs work." },
        { status: 503 },
      );
    } else {
      return Response.json({ error: "Upload a CV or paste its text." }, { status: 400 });
    }

    const resultado = verificar(claims, personaId);
    return Response.json({ claims, resultado, extraccion });
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError)
      return Response.json({ error: "The Anthropic API key isn't valid." }, { status: 502 });
    if (error instanceof Anthropic.RateLimitError)
      return Response.json({ error: "API rate limit reached. Wait a moment and try again." }, { status: 429 });
    if (error instanceof Anthropic.APIError)
      return Response.json({ error: `Claude API error (${error.status}).` }, { status: 502 });
    return Response.json({ error: (error as Error).message }, { status: 500 });
  }
}

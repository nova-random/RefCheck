// POST /api/me/verify — the candidate checks their own CV. Multipart form: `cv` (PDF or .txt) or `cvTexto`,
// and optionally their work-life report as `vidaLaboral` (PDF or .txt) or `vidaTexto`.
// Claude reads both documents (in parallel); the comparison is deterministic (lib/cv-review.ts).
// With an account, the CV and the result are saved to the candidate's profile (lib/candidate-cv.ts) and /me
// shows them from then on. The work-life report itself is never stored, only how each line compared with it.
import { extraerClaims, extraerVidaLaboral, hayClave } from "@/lib/claude";
import { guardarMiCv, puedoGuardar } from "@/lib/candidate-cv";
import { revisarCvCandidato } from "@/lib/cv-review";
import { ErrorUsuario, respuestaError } from "@/lib/server";

async function leer(form: FormData, fichero: string, texto: string): Promise<{ texto?: string; pdfBase64?: string } | null> {
  const f = form.get(fichero);
  if (f instanceof File && f.size > 0) {
    if (f.size > 15 * 1024 * 1024) throw new ErrorUsuario("That file is larger than 15 MB.");
    if (/\.(docx?|pages|odt)$/i.test(f.name)) throw new ErrorUsuario("We can't read Word files yet. Save it as a PDF or paste the text.");
    const bytes = Buffer.from(await f.arrayBuffer());
    const pdf = f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf");
    return pdf ? { pdfBase64: bytes.toString("base64") } : { texto: bytes.toString("utf8") };
  }
  const t = (form.get(texto) as string | null)?.trim();
  return t ? { texto: t } : null;
}

export async function POST(request: Request) {
  try {
    const form = await request.formData();
    const cv = await leer(form, "cv", "cvTexto");
    const vida = await leer(form, "vidaLaboral", "vidaTexto");
    if (!cv) throw new ErrorUsuario("Add your CV first: a PDF, or paste the text.");
    if (!hayClave()) throw new ErrorUsuario("Reading documents needs ANTHROPIC_API_KEY in .env.local.", 503);

    const [claims, vidaLaboral] = await Promise.all([extraerClaims(cv), vida ? extraerVidaLaboral(vida) : Promise.resolve(null)]);
    if (!claims.experiencias.length)
      throw new ErrorUsuario("We couldn't find any work experience in that CV. If it's a scanned image, try pasting the text.");
    const revision = revisarCvCandidato(claims, vidaLaboral);
    const guardado = await puedoGuardar();
    if (guardado) await guardarMiCv(claims, revision);
    return Response.json({ ...revision, guardado });
  } catch (e) {
    return respuestaError(e);
  }
}

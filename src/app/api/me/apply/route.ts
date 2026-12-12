// POST /api/me/apply — JSON { oferta: "company_id:position_id" }: the candidate applies with their saved,
// checked CV, which lands in that position for the recruiter (lib/candidate-cv.ts).
import { postular } from "@/lib/candidate-cv";
import { ErrorUsuario, respuestaError } from "@/lib/server";

export async function POST(request: Request) {
  try {
    const { oferta } = (await request.json()) as { oferta?: string };
    if (!oferta) throw new ErrorUsuario("Choose a job to apply to.");
    return Response.json({ ok: true, ...(await postular(oferta)) });
  } catch (e) {
    return respuestaError(e);
  }
}

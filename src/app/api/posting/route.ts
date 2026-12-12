// POST /api/posting — multipart `fichero`, `texto` or `url` with a job posting. Returns the position Claude
// reads from it (title, place, requirements) for the recruiter to review before saving.
import { hayClave, leerOferta } from "@/lib/claude";
import { documentoDe, ErrorUsuario, respuestaError } from "@/lib/server";

export async function POST(request: Request) {
  try {
    const doc = await documentoDe(await request.formData());
    if (!doc) throw new ErrorUsuario("Paste the link or the text of the posting, or upload the document.");
    if (!hayClave()) {
      if (doc.jobPosting?.titulo)
        return Response.json({
          oferta: { titulo: doc.jobPosting.titulo, departamento: null, ubicacion: doc.jobPosting.ubicacion ?? null, resumen: "", requisitos: [] },
          documento: doc.nombre,
          url: doc.url ?? null,
          descripcion: doc.texto ?? "",
        });
      throw new ErrorUsuario("ANTHROPIC_API_KEY is missing from .env.local, so postings can't be read.", 503);
    }
    const oferta = await leerOferta({ texto: doc.texto, pdfBase64: doc.pdfBase64 });
    if (doc.jobPosting?.ubicacion && !oferta.ubicacion) oferta.ubicacion = doc.jobPosting.ubicacion;
    return Response.json({ oferta, documento: doc.nombre, url: doc.url ?? null, descripcion: doc.texto ?? oferta.resumen });
  } catch (e) {
    return respuestaError(e);
  }
}

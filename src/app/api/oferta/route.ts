// POST /api/oferta — multipart `fichero`, `texto` or `url` with a job posting. Returns the position Claude
// reads from it (title, place, requirements) for the recruiter to review before saving.
import { hayClave, leerOferta } from "@/lib/claude";
import { documentoDe, ErrorUsuario, respuestaError } from "@/lib/servidor";

export async function POST(request: Request) {
  try {
    const doc = await documentoDe(await request.formData());
    if (!doc) throw new ErrorUsuario("Pega el enlace o el texto de la oferta, o sube el documento.");
    if (!hayClave()) {
      if (doc.jobPosting?.titulo)
        return Response.json({
          oferta: { titulo: doc.jobPosting.titulo, departamento: null, ubicacion: doc.jobPosting.ubicacion ?? null, resumen: "", requisitos: [] },
          documento: doc.nombre,
          url: doc.url ?? null,
          descripcion: doc.texto ?? "",
        });
      throw new ErrorUsuario("Falta ANTHROPIC_API_KEY en .env.local para leer ofertas.", 503);
    }
    const oferta = await leerOferta({ texto: doc.texto, pdfBase64: doc.pdfBase64 });
    if (doc.jobPosting?.ubicacion && !oferta.ubicacion) oferta.ubicacion = doc.jobPosting.ubicacion;
    return Response.json({ oferta, documento: doc.nombre, url: doc.url ?? null, descripcion: doc.texto ?? oferta.resumen });
  } catch (e) {
    return respuestaError(e);
  }
}

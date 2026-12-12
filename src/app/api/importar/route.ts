// GET /api/importar?plataforma=personio&cuenta=derporis — the open postings on a company's public job board.
import { importarOfertas, PLATAFORMAS, type Plataforma } from "@/lib/importar";
import { ErrorUsuario, respuestaError } from "@/lib/servidor";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const plataforma = url.searchParams.get("plataforma") as Plataforma;
  const cuenta = url.searchParams.get("cuenta") ?? "";
  try {
    if (!PLATAFORMAS.includes(plataforma)) throw new ErrorUsuario("Elige una plataforma.");
    if (!cuenta.trim()) throw new ErrorUsuario("Escribe el nombre de tu cuenta o la dirección de tu página de empleo.");
    return Response.json(await importarOfertas(plataforma, cuenta));
  } catch (e) {
    return respuestaError(e);
  }
}

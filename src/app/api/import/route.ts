// POST /api/import { plataformas: [{ plataforma, cuenta }] }
// Reads the open postings of a company on every platform it uses, and joins the same posting found on
// several of them. ATS job boards are read for real (public); InfoJobs and LinkedIn after them, since
// without access they mirror what the company publishes elsewhere.
import {
  agrupar,
  importarExtra,
  importarOfertas,
  PLATAFORMAS,
  PLATAFORMAS_EXTRA,
  type Plataforma,
  type PlataformaExtra,
  type ResultadoPlataforma,
} from "@/lib/job-boards";
import { ErrorUsuario, mensajeError, respuestaError } from "@/lib/server";

const MAX_OFERTAS = 150;
// LinkedIn through Apify can take a minute or two.
export const maxDuration = 300;

export async function POST(request: Request) {
  try {
    const { plataformas } = (await request.json()) as { plataformas?: { plataforma: string; cuenta: string }[] };
    const pedidas = (plataformas ?? []).filter((p) => p.cuenta?.trim());
    if (!pedidas.length) throw new ErrorUsuario("Choose at least one platform and enter your account.");

    const ats = pedidas.filter((p) => PLATAFORMAS.includes(p.plataforma as Plataforma));
    const extra = pedidas.filter((p) => PLATAFORMAS_EXTRA.includes(p.plataforma as PlataformaExtra));
    if (ats.length + extra.length !== pedidas.length) throw new ErrorUsuario("We don't know one of those platforms.");

    const fallo = (plataforma: ResultadoPlataforma["plataforma"], cuenta: string, e: unknown): ResultadoPlataforma => ({
      plataforma,
      cuenta,
      modo: "real",
      total: 0,
      error: mensajeError(e),
      ofertas: [],
    });

    const deAts = await Promise.all(
      ats.map(async ({ plataforma, cuenta }) => {
        try {
          const r = await importarOfertas(plataforma as Plataforma, cuenta);
          return { plataforma: plataforma as Plataforma, cuenta, modo: "real" as const, total: r.total, error: null, ofertas: r.ofertas };
        } catch (e) {
          return fallo(plataforma as Plataforma, cuenta, e);
        }
      }),
    );
    const otras = deAts.flatMap((r) => r.ofertas);
    const deExtra = await Promise.all(
      extra.map(({ plataforma, cuenta }) =>
        importarExtra(plataforma as PlataformaExtra, cuenta, otras).catch((e) => fallo(plataforma as PlataformaExtra, cuenta, e)),
      ),
    );
    const resultados = [...deAts, ...deExtra];
    const ofertas = agrupar(resultados);
    return Response.json({
      resultados: resultados.map(({ ofertas: o, ...r }) => ({ ...r, encontradas: o.length })),
      ofertas: ofertas.slice(0, MAX_OFERTAS),
      total: ofertas.length,
    });
  } catch (e) {
    return respuestaError(e);
  }
}

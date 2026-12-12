// GET /api/positions/:id/candidates/:cid/report — the candidate's verification report as a PDF (lib/informe-texto.ts,
// lib/pdf.ts): the same content the MCP server's get_candidate gives. Needs the recruiter's session, like the rest
// of the app; the MCP server's get_report_pdf links here.
import { filasCandidatos } from "@/lib/dashboard";
import { pdfCandidato } from "@/lib/informe-texto";
import { ErrorUsuario, respuestaError } from "@/lib/server";
import { listar } from "@/lib/store";

export async function GET(_request: Request, ctx: RouteContext<"/api/positions/[id]/candidates/[cid]/report">) {
  const { id, cid } = await ctx.params;
  try {
    const f = filasCandidatos(await listar()).find((x) => x.p.id === id && x.c.id === cid);
    if (!f) throw new ErrorUsuario("That candidate doesn't exist.", 404);
    const nombre = `Fast check - ${f.c.nombre}.pdf`.replace(/["\\/]/g, "");
    return new Response(Buffer.from(pdfCandidato(f)), {
      headers: {
        "content-type": "application/pdf",
        "content-disposition": `inline; filename="${nombre.replace(/[^\x20-\x7e]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(nombre)}`,
        "cache-control": "no-store",
      },
    });
  } catch (e) {
    return respuestaError(e);
  }
}

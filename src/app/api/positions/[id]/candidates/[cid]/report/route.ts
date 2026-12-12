// GET /api/positions/:id/candidates/:cid/report — the candidate's verification report as a PDF: the same document
// the profile's "Export PDF" prints (lib/informe-candidato.ts). Needs the recruiter's session, like the rest of the
// app; the MCP server's get_report_pdf links here.
import { pdfCandidato } from "@/lib/informe-candidato";
import { ErrorUsuario, respuestaError } from "@/lib/server";
import { obtener } from "@/lib/store";

export async function GET(_request: Request, ctx: RouteContext<"/api/positions/[id]/candidates/[cid]/report">) {
  const { id, cid } = await ctx.params;
  try {
    const pos = await obtener(id);
    const c = pos?.candidatos.find((x) => x.id === cid);
    if (!pos || !c) throw new ErrorUsuario("That candidate doesn't exist.", 404);
    const informe = await pdfCandidato(c, pos);
    if (!informe) throw new ErrorUsuario(c.error ?? "This CV hasn't been checked yet. Check it from the position.", 409);
    const { pdf, nombre } = informe;
    return new Response(Buffer.from(pdf), {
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

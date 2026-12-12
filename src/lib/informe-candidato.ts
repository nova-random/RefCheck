// A candidate's verification report as a PDF file, built from the same full profile the candidate page shows
// (perfilCompleto), so the file from /api/.../report and the MCP server's get_report_pdf is the one "Export PDF"
// prints on that page. The interview guide is the one the profile opens with.
import { empresa } from "./company";
import { informePdf, tituloInforme } from "./informe-pdf";
import { perfilCompleto } from "./perfil-verificado";
import type { CandidatoPos, Posicion } from "./positions";

/** The report and its file name; null while the CV hasn't been read yet. */
export async function pdfCandidato(c: CandidatoPos, pos: Posicion): Promise<{ pdf: Uint8Array; nombre: string } | null> {
  const perfil = await perfilCompleto(c, pos, (await empresa()).nombre);
  if (!perfil) return null;
  return { pdf: informePdf(perfil, perfil.guide), nombre: `${tituloInforme(perfil)}.pdf`.replace(/:\s*/g, " - ").replace(/[\\/:*?"<>|]/g, "-") };
}

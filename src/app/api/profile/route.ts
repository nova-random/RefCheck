// POST /api/profile — multipart form: `cv` (PDF or text file), `texto`, or `cvId` (an id from data/cvs/verdad.json).
// Answers a PerfilVerificado. With an API key, Claude judges the achievements against the HR records.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { extraerClaims, hayClave, juzgarLogros } from "@/lib/claude";
import { evaluarCv } from "@/lib/evaluar";
import { ErrorUsuario, respuestaError } from "@/lib/server";
import type { CvClaims } from "@/lib/types";

interface EntradaCv {
  id: string;
  archivo: string;
  persona_id: string;
  claims: CvClaims;
}

const CARPETA = path.join(process.cwd(), "data", "cvs");

export async function POST(request: Request) {
  try {
    const form = await request.formData();
    const fichero = form.get("cv");
    const texto = (form.get("texto") as string | null)?.trim() || "";
    const cvId = (form.get("cvId") as string | null)?.trim() || "";

    let claims: CvClaims;
    let personaId: string | null = null;

    if (cvId) {
      const verdad = JSON.parse(await readFile(path.join(CARPETA, "verdad.json"), "utf8")) as EntradaCv[];
      const entrada = verdad.find((e) => e.id === cvId);
      if (!entrada) throw new ErrorUsuario("Ese CV de ejemplo no existe.", 404);
      personaId = entrada.persona_id;
      if (hayClave()) {
        const pdfBase64 = (await readFile(path.join(CARPETA, entrada.archivo))).toString("base64");
        claims = await extraerClaims({ pdfBase64 });
      } else {
        claims = entrada.claims;
      }
    } else if ((fichero instanceof File && fichero.size > 0) || texto) {
      if (!hayClave())
        throw new ErrorUsuario("Falta ANTHROPIC_API_KEY en .env.local: sin clave solo funcionan los CV de ejemplo (cvId).", 503);
      let pdfBase64: string | undefined;
      let cvTexto = texto;
      if (fichero instanceof File && fichero.size > 0) {
        if (fichero.size > 15 * 1024 * 1024) throw new ErrorUsuario("El archivo pesa más de 15 MB.");
        const bytes = Buffer.from(await fichero.arrayBuffer());
        if (fichero.type === "application/pdf" || fichero.name.toLowerCase().endsWith(".pdf")) pdfBase64 = bytes.toString("base64");
        else cvTexto = bytes.toString("utf8");
      }
      claims = await extraerClaims({ texto: cvTexto || undefined, pdfBase64 });
    } else {
      throw new ErrorUsuario("Sube un CV, pega su texto o indica un cvId.");
    }

    return Response.json(await evaluarCv(claims, { personaId, juez: hayClave() ? juzgarLogros : undefined }));
  } catch (e) {
    return respuestaError(e);
  }
}

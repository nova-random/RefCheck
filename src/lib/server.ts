// Server-side helpers shared by the API routes: reading uploaded documents, checking a candidate, errors.
import Anthropic from "@anthropic-ai/sdk";
import { verificar } from "./checks";
import { extraerClaims, hayClave } from "./claude";
import { aTexto, ErrorImportacion } from "./job-boards";
import { ErrorAuth } from "./auth";
import type { CandidatoPos, Posicion } from "./positions";

export class ErrorUsuario extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

export interface Documento {
  nombre: string;
  texto?: string;
  pdfBase64?: string;
  url?: string;
  /** Title and place from a schema.org JobPosting, when the page has one. */
  jobPosting?: { titulo?: string; ubicacion?: string; empresa?: string };
}

const esPdf = (f: File) => f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf");

/** A file (PDF or plain text), pasted text, or a link, from a multipart form. */
export async function documentoDe(form: FormData): Promise<Documento | null> {
  const f = form.get("fichero");
  if (f instanceof File && f.size > 0) {
    if (f.size > 15 * 1024 * 1024) throw new ErrorUsuario("The file is larger than 15 MB.");
    const bytes = Buffer.from(await f.arrayBuffer());
    if (esPdf(f)) return { nombre: f.name, pdfBase64: bytes.toString("base64") };
    if (/\.(docx?|pages|odt)$/i.test(f.name))
      throw new ErrorUsuario("We can't read Word files yet. Save it as a PDF or paste the text.");
    return { nombre: f.name, texto: bytes.toString("utf8") };
  }
  const url = (form.get("url") as string | null)?.trim();
  if (url) return documentoDeUrl(url);
  const texto = (form.get("texto") as string | null)?.trim();
  if (texto) {
    if (/^https?:\/\/\S+$/.test(texto)) return documentoDeUrl(texto);
    return { nombre: (form.get("nombre") as string | null)?.trim() || "Pasted text", texto };
  }
  return null;
}

async function documentoDeUrl(url: string): Promise<Documento> {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    throw new ErrorUsuario("That link isn't valid.");
  }
  if (!/^https?:$/.test(u.protocol)) throw new ErrorUsuario("That link isn't valid.");
  if (/(^|\.)linkedin\.com$/i.test(u.hostname))
    throw new ErrorUsuario("LinkedIn doesn't let us read its pages. Copy the posting text and paste it here.");
  if (/^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|0\.|\[)/i.test(u.hostname) || u.hostname.endsWith(".local"))
    throw new ErrorUsuario("That link isn't a public page.");

  let html: string;
  try {
    const r = await fetch(u, {
      headers: { "user-agent": "Mozilla/5.0 (compatible; FastCheck/0.1)", accept: "text/html,*/*" },
      signal: AbortSignal.timeout(12000),
      redirect: "follow",
      cache: "no-store",
    });
    if (!r.ok) throw new Error(String(r.status));
    html = (await r.text()).slice(0, 2_000_000);
  } catch {
    throw new ErrorUsuario("We couldn't open that link (some sites can't be read). Paste the posting text.");
  }

  const doc: Documento = { nombre: u.hostname.replace(/^www\./, ""), url: u.toString() };
  // Many job pages describe the posting in schema.org JSON-LD: the cleanest source when it is there.
  for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const datos = [JSON.parse(m[1].trim())].flat().flatMap((x) => (x?.["@graph"] ? x["@graph"] : [x]));
      const jp = datos.find((x) => [x?.["@type"]].flat().includes("JobPosting"));
      if (jp) {
        const lugar = [jp.jobLocation].flat()[0]?.address;
        doc.jobPosting = {
          titulo: jp.title,
          empresa: jp.hiringOrganization?.name,
          ubicacion: jp.jobLocationType === "TELECOMMUTE" ? "Remote" : lugar?.addressLocality,
        };
        doc.texto = `${jp.title ?? ""}\n\n${aTexto(jp.description)}`;
        return doc;
      }
    } catch {
      // not valid JSON: ignore that block
    }
  }
  const cuerpo = /<main[\s\S]*<\/main>/i.exec(html)?.[0] ?? /<body[\s\S]*<\/body>/i.exec(html)?.[0] ?? html;
  doc.texto = aTexto(cuerpo.replace(/<(nav|header|footer)[\s\S]*?<\/\1>/gi, " "));
  if (doc.texto.length < 200)
    throw new ErrorUsuario("That page doesn't show the posting text. Paste the text instead.");
  return doc;
}

/** Reads the CV if needed, then runs the deterministic check. Mutates and returns the candidate. */
/**
 * Whether CVs are checked against the network when read. On by default again now that the reworked
 * check is in (flujo_verificacion.md). VERIFICAR=0 turns it off: the CV is only read and laid out,
 * with nothing marked as verified.
 */
const VERIFICAR = process.env.VERIFICAR !== "0";

export async function comprobar(c: CandidatoPos, cv?: { texto?: string; pdfBase64?: string }): Promise<CandidatoPos> {
  if (!c.claims || cv) {
    const texto = cv?.texto ?? c.texto ?? undefined;
    if (!texto && !cv?.pdfBase64) throw new ErrorUsuario("There's no CV to check. Upload the PDF or paste the text.");
    if (!hayClave())
      throw new ErrorUsuario("ANTHROPIC_API_KEY is missing from .env.local. Without a key, only sample CVs can be checked.", 503);
    c.claims = await extraerClaims({ texto, pdfBase64: cv?.pdfBase64 });
    if (!c.claims.experiencias.length)
      throw new ErrorUsuario("We found no work experience in this CV. If it's a scanned image, paste the text.");
  }
  c.nombre = c.claims.nombre || c.nombre;
  c.titular = c.claims.titular;
  c.ciudad = c.claims.ciudad;
  c.resultado = VERIFICAR ? verificar(c.claims, c.personaId) : null;
  c.estado = "listo";
  c.error = null;
  c.texto = null;
  c.comprobado = new Date().toISOString();
  return c;
}

export function buscar(ps: Posicion[], id: string): Posicion {
  const p = ps.find((x) => x.id === id);
  if (!p) throw new ErrorUsuario("That position doesn't exist.", 404);
  return p;
}

export function mensajeError(e: unknown): string {
  if (e instanceof Anthropic.AuthenticationError) return "The Anthropic API key isn't valid.";
  if (e instanceof Anthropic.RateLimitError) return "Claude API rate limit reached. Wait a moment and try again.";
  if (e instanceof Anthropic.APIError) return `Claude API error (${e.status}).`;
  return (e as Error).message || "Something went wrong.";
}

export function respuestaError(e: unknown) {
  const status =
    e instanceof ErrorUsuario || e instanceof ErrorAuth ? e.status : e instanceof ErrorImportacion ? 422 : e instanceof Anthropic.APIError ? 502 : 500;
  if (status === 500) console.error(e);
  return Response.json({ error: mensajeError(e) }, { status });
}

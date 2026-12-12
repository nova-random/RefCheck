// One person, once per position: a CV that comes in again (the same file, the same text, or the same person
// with another version of their CV) isn't added a second time. Checked on every way in: upload, pasted text,
// the MCP's add_candidate and the ATS import.
import { createHash } from "node:crypto";
import { normalizar } from "./data";
import type { CandidatoPos } from "./positions";

/** The same document, whatever its spacing or case: a hash of its text, or of the PDF's bytes. */
export function huellaDe(doc: { texto?: string; pdfBase64?: string }): string | null {
  const fuente = doc.texto ? doc.texto.toLowerCase().replace(/\s+/g, " ").trim() : doc.pdfBase64;
  return fuente ? createHash("sha256").update(fuente).digest("hex").slice(0, 32) : null;
}

const empresas = (c: CandidatoPos) => new Set((c.claims?.experiencias ?? []).map((e) => normalizar(e.empresa)).filter(Boolean));

/**
 * The candidate already in the position who is this same person, if any. The same document, the same
 * person of the network, the same ATS applicant, or the same name with at least one company in common
 * (a name alone could be two people).
 */
export function duplicadoDe(candidatos: CandidatoPos[], c: CandidatoPos): CandidatoPos | null {
  const persona = c.resultado?.candidato?.persona_id ?? c.personaId;
  const nombre = normalizar(c.claims?.nombre || "");
  const suyas = empresas(c);
  return (
    candidatos.find((x) => {
      if (x.id === c.id) return false;
      if (c.huella && x.huella === c.huella) return true;
      if (c.origen && x.origen && c.origen.plataforma === x.origen.plataforma && c.origen.externalId === x.origen.externalId) return true;
      if (persona && persona === (x.resultado?.candidato?.persona_id ?? x.personaId)) return true;
      if (c.estado !== "listo" || x.estado !== "listo") return false;
      return !!nombre && nombre === normalizar(x.claims?.nombre || "") && [...empresas(x)].some((e) => suyas.has(e));
    }) ?? null
  );
}

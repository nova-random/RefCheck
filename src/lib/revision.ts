// What happens to a profile once its checks are built (see flujo_verificacion.md):
// - No verdict without evidence: a claim with no source can only be "not verified".
// - How embellished the CV looks ("riesgo de adorno"), from signals anyone can recompute.
// - Which claims are critical for this position: those get checked through every source, and a
//   critical claim left without sources goes red and to the top of the interview guide.
// All of it is deterministic; lib/claude.ts can do the risk and the critical picks better when
// there is a key, and these functions are its fallback and its guard rails.
import type { Check, Perfil } from "@/app/candidate-profile/data";
import { normalizar } from "./data";
import type { Posicion } from "./positions";
import type { CvClaims, Hallazgo } from "./types";

export type Riesgo = "low" | "medium" | "high";

export interface Revision {
  riesgo: Riesgo;
  motivos: string[];
  criticas: { id: string; motivo: string }[];
}

/** How many claims get checked in depth: more when the CV looks embellished. */
export const topeCriticas = (r: Riesgo) => (r === "high" ? 8 : 5);

// —— no verdict without evidence ——

/** A verdict (verified, doubtful, false) needs at least one source; without one it is "not verified". */
export function exigirEvidencia(checks: Record<string, Check>) {
  for (const ch of Object.values(checks)) {
    if (ch.status === "unverified" || ch.sources.length > 0) continue;
    ch.status = "unverified";
    ch.confidence = 0;
    ch.method = [...ch.method, "No source backs a verdict, so it stays not verified."];
    ch.question ??= `Can you walk me through this: ${ch.label}?`;
  }
}

// —— embellishment signals ——

export interface SenalesAdorno {
  /** Runs of 4 words copied from the job posting. */
  frasesCalcadas: string[];
  /** Share (0–1) of the position's keywords that appear in the CV. */
  palabrasOferta: number;
  /** Inconsistencies the deterministic check already found (titles, years, dates). */
  incoherencias: string[];
  /** Achievements with round figures and no context: easy to write, hard to check. */
  logrosGenericos: string[];
}

const INCOHERENCIAS = new Set(["TITULO_INFLADO", "ANOS_INFLADOS", "FECHAS_DISTINTAS", "SALTO_SENIORITY", "FECHAS_IMPOSIBLES", "SOLAPAMIENTO"]);

function textoCv(claims: CvClaims): string {
  return normalizar(
    [
      claims.titular ?? "",
      ...claims.experiencias.flatMap((e) => [e.puesto, e.descripcion ?? ""]),
      ...claims.logros,
    ].join(" . "),
  );
}

function frasesDe(texto: string, n = 4): Set<string> {
  const p = normalizar(texto).split(" ").filter((w) => w.length > 2);
  const out = new Set<string>();
  for (let i = 0; i + n <= p.length; i++) out.add(p.slice(i, i + n).join(" "));
  return out;
}

const REDONDO = /(\b\d*[05]0\s?%|\b\d*[05]\s?%|\bx\s?\d+\b|\b\d+x\b|\bm[aá]s de \d+|\bover \d+|\bmore than \d+)/i;

export function senalesAdorno(claims: CvClaims, pos: Pick<Posicion, "descripcion" | "requisitos">, hallazgos: Hallazgo[] = []): SenalesAdorno {
  const cv = textoCv(claims);
  const frasesCv = frasesDe(cv);
  const frasesCalcadas = [...frasesDe(pos.descripcion ?? "")].filter((f) => frasesCv.has(f)).slice(0, 10);

  const palabras = [...new Set(pos.requisitos.flatMap((r) => r.palabras.map(normalizar)).filter(Boolean))];
  const enCv = palabras.filter((w) => ` ${cv} `.includes(` ${w} `));
  const palabrasOferta = palabras.length ? enCv.length / palabras.length : 0;

  const incoherencias = [...new Set(hallazgos.filter((h) => INCOHERENCIAS.has(h.codigo) && h.nivel !== "ok").map((h) => h.titulo))];
  // A figure with no concrete context (no team, product, client or period named): short and round.
  const logrosGenericos = claims.logros.filter((l) => REDONDO.test(l) && l.trim().split(/\s+/).length <= 14);

  return { frasesCalcadas, palabrasOferta, incoherencias, logrosGenericos };
}

/** The risk from the signals alone, with the reasons a recruiter would read. */
export function riesgoDeterminista(s: SenalesAdorno): { riesgo: Riesgo; motivos: string[] } {
  const motivos: string[] = [];
  let puntos = 0;
  if (s.frasesCalcadas.length >= 2) {
    puntos += s.frasesCalcadas.length >= 4 ? 1.5 : 1;
    motivos.push(`Copies ${s.frasesCalcadas.length} phrases word for word from the job posting.`);
  }
  if (s.palabrasOferta >= 0.7) {
    puntos += 0.5;
    motivos.push(`Uses ${Math.round(s.palabrasOferta * 100)}% of the posting's keywords.`);
  }
  if (s.incoherencias.length) {
    puntos += Math.min(2, s.incoherencias.length);
    motivos.push(`Inconsistencies with the records: ${s.incoherencias.slice(0, 3).join("; ")}.`);
  }
  if (s.logrosGenericos.length) {
    puntos += s.logrosGenericos.length >= 2 ? 1 : 0.5;
    motivos.push(`${s.logrosGenericos.length} achievement(s) with round figures and no context.`);
  }
  const riesgo: Riesgo = puntos >= 2.5 ? "high" : puntos >= 1 ? "medium" : "low";
  if (!motivos.length) motivos.push("No signs of tailoring or embellishment.");
  return { riesgo, motivos };
}

// —— critical claims ——

export interface LineaRevisable {
  id: string;
  label: string;
  claimed: string;
  /** The CV item it belongs to, e.g. "Experience · Acme". */
  item: string;
}

/** The claims that can be critical: everything but the simulated public footprint. */
export function lineasRevisables(perfil: Pick<Perfil, "checks" | "checkOrder" | "checkItem" | "itemLabel">): LineaRevisable[] {
  return perfil.checkOrder
    .filter((id) => !id.startsWith("pub-"))
    .map((id) => ({ id, label: perfil.checks[id].label, claimed: perfil.checks[id].claimed, item: perfil.itemLabel[perfil.checkItem[id]] ?? "" }));
}

const REVISABLE_SIN_CLAUDE = /^(e\d+-(co|role|dates)|years|logro-\d+)$/;
// Words of a focus sentence that say nothing about which claim it means.
const VACIAS = new Set(
  "validate first really worked their there which about often inflated costliest false posting stretched stretch common borrow business roles easy what gets most this that just from into jobs role title titles experience validar primero realmente trabajo".split(" "),
);

/** Without Claude: claims that back a requirement (must-haves first) or the recruiter's focus. */
export function criticasDeterministas(
  lineas: LineaRevisable[],
  pos: Pick<Posicion, "requisitos" | "enfoque">,
  tope: number,
): { id: string; motivo: string }[] {
  const enfoque = new Set(normalizar(pos.enfoque ?? "").split(" ").filter((w) => w.length > 4 && !VACIAS.has(w)));
  // Without Claude, only what a work history can back: stages, years and achievements.
  const puntuadas = lineas.filter((l) => REVISABLE_SIN_CLAUDE.test(l.id)).map((l, orden) => {
    const t = ` ${normalizar(`${l.label} ${l.claimed} ${l.item}`)} `;
    let puntos = 0;
    let motivo = "";
    for (const r of [...pos.requisitos].sort((a, b) => Number(b.critico) - Number(a.critico))) {
      if (r.palabras.some((w) => w && t.includes(` ${normalizar(w)} `))) {
        puntos += r.critico ? 3 : 1;
        motivo ||= r.critico ? `Backs "${r.texto}", a must-have for this role.` : `Backs "${r.texto}".`;
      }
    }
    const conEnfoque = [...enfoque].filter((w) => t.includes(` ${w} `)).length;
    if (conEnfoque) {
      puntos += Math.min(2, conEnfoque);
      motivo ||= "It is what the recruiter asked to validate first.";
    }
    return { id: l.id, motivo, puntos, orden };
  });
  return puntuadas
    .filter((x) => x.puntos > 0)
    .sort((a, b) => b.puntos - a.puntos || a.orden - b.orden)
    .slice(0, tope)
    .map(({ id, motivo }) => ({ id, motivo }));
}

// —— onto the profile ——

/** Marks the critical claims (capped by risk), keeps the risk, and puts critical gaps first in the guide. */
export function aplicarRevision(perfil: Perfil, r: Revision): Perfil {
  const tope = topeCriticas(r.riesgo);
  const checks = { ...perfil.checks };
  const criticas = r.criticas.filter((x) => checks[x.id]).slice(0, tope);
  for (const { id, motivo } of criticas) {
    const ch = { ...checks[id], critical: motivo || "Critical for this role." };
    if (ch.status !== "verified") ch.question ??= `Can you walk me through this: ${ch.label}?`;
    checks[id] = ch;
  }
  // Critical claims left without sources lead the interview guide.
  const sinFuentes = criticas.map((x) => x.id).filter((id) => checks[id].status === "unverified");
  const guide = [...new Set([...sinFuentes, ...perfil.guide])].slice(0, Math.max(3, sinFuentes.length));
  return { ...perfil, checks, guide, revision: { riesgo: r.riesgo, motivos: r.motivos, tope } };
}

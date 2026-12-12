// The overall verdict and score from everything the profile knows, not just the original rule engine:
// the HR records (evaluar.ts), the verification agent, earlier verifications and the referees. The
// list, the dashboard and the MCP read `c.resultado`, so this is what gets stored there once the full
// profile exists (perfil-verificado.ts → recalcularResultado).
//
// Also settles the concerns our checks derive from other claims ("Two jobs at once", "Gap in the
// career", "Very fast promotion"): they rest on dates and titles, so once those are verified the
// concern is a confirmed fact (still worth asking about), and once one of them is false it says so.
import type { Check, Perfil, Status } from "@/app/candidate-profile/data";
import type { CvClaims, Hallazgo, Nivel, ResultadoCheck } from "./types";

// Same weights as the original engine (checks.ts): a stage costs at most its worst claim.
const PESO_NIVEL: Record<Nivel, number> = { ok: 0, info: 0, aviso: 7, alerta: 20 };
const PESO_STATUS: Record<Status, number> = { verified: 0, unverified: 0, partial: 7, false: 20 };

export const veredictoDe = (puntuacion: number): ResultadoCheck["veredicto"] =>
  puntuacion >= 80 ? "Consistente" : puntuacion >= 50 ? "Revisar" : "Alto riesgo";

/** Stage index of a claim id ("e2-role" → 2), or null for claims not tied to a stage. */
export const etapaDeId = (id: string): number | null => {
  const m = /^e(\d+)-/.exec(id);
  return m ? Number(m[1]) : null;
};

// Findings the profile doesn't show as a claim, so they still count from the original engine.
const SOLO_MOTOR = new Set<Hallazgo["codigo"]>(["ETAPA_OMITIDA"]);

export interface Combinado {
  falsas: number;
  dudosas: number;
  sinVerificar: number;
  verificadas: number;
  /** CV lines (job stages) with a false claim, and stages not yet settled either way. */
  contradichas: number;
  pendientes: number;
  /** Claims the verification agent settled with sources. */
  porAgente: number;
}

/** The original result with the score, verdict and line counts recomputed from the profile's claims. */
export function combinarResultado(r: ResultadoCheck, perfil: Pick<Perfil, "checks" | "checkOrder">): ResultadoCheck {
  const motor = r.motor ?? { puntuacion: r.puntuacion, veredicto: r.veredicto };
  const ids = perfil.checkOrder.filter((id) => !id.startsWith("pub-") && perfil.checks[id]);

  const peorPorEtapa = new Map<number, number>();
  let penalizacion = 0;
  for (const id of ids) {
    const p = PESO_STATUS[perfil.checks[id].status];
    const e = etapaDeId(id);
    if (e === null) penalizacion += p;
    else peorPorEtapa.set(e, Math.max(peorPorEtapa.get(e) ?? 0, p));
  }
  for (const h of r.hallazgos) if (SOLO_MOTOR.has(h.codigo)) penalizacion += PESO_NIVEL[h.nivel];
  for (const p of peorPorEtapa.values()) penalizacion += p;
  const puntuacion = Math.max(0, 100 - penalizacion);

  const n: Record<Status, number> = { verified: 0, partial: 0, unverified: 0, false: 0 };
  for (const id of ids) n[perfil.checks[id].status]++;

  // A line is a job stage: contradicted if any of its facts is false, settled if company and dates are verified.
  const etapas = [...new Set(ids.map(etapaDeId).filter((e): e is number => e !== null))];
  const de = (e: number, campo: string) => perfil.checks[`e${e}-${campo}`]?.status;
  const contradichas = etapas.filter((e) => ["co", "role", "dates"].some((x) => de(e, x) === "false")).length;
  const pendientes = etapas.filter(
    (e) => !["co", "role", "dates"].some((x) => de(e, x) === "false") && !(de(e, "co") === "verified" && de(e, "dates") === "verified"),
  ).length;
  const porAgente = ids.filter((id) => perfil.checks[id].method[0]?.startsWith("Checked by the verification agent")).length;

  // A false claim, or more than one doubtful, is never "consistent", whatever the score.
  const porScore = veredictoDe(puntuacion);
  const veredicto = porScore === "Consistente" && (n.false > 0 || n.partial >= 2) ? "Revisar" : porScore;

  return {
    ...r,
    puntuacion,
    veredicto,
    motor,
    combinado: { falsas: n.false, dudosas: n.partial, sinVerificar: n.unverified, verificadas: n.verified, contradichas, pendientes, porAgente },
  };
}

// —— derived concerns ——

const TIPO_DERIVADA: Record<string, "solape" | "hueco" | "ascenso"> = {
  "Two jobs at once": "solape",
  "Gap in the career": "hueco",
  "Very fast promotion": "ascenso",
};

/** The other stage a derived concern talks about: the one whose company its text names. */
function otraEtapa(claims: CvClaims, i: number, texto: string): number | null {
  const t = texto.toLowerCase();
  const j = claims.experiencias.findIndex((x, k) => k !== i && x.empresa.trim() && t.includes(x.empresa.trim().toLowerCase()));
  return j >= 0 ? j : null;
}

/**
 * Settles "Two jobs at once", "Gap in the career" and "Very fast promotion" from the claims they rest on.
 * Facts verified → the CV is telling the truth about it: verified, with their sources, and the interview
 * question stays when the engine flagged it as a warning (a confirmed overlap is still worth asking about).
 * A fact false → the concern says it rests on it and stays open; the false fact is what counts.
 */
export function resolverDerivadas(perfil: Perfil, claims: CvClaims | null, hallazgos: Hallazgo[]): Perfil {
  if (!claims) return perfil;
  const checks = { ...perfil.checks };
  let cambio = false;
  for (const id of perfil.checkOrder) {
    const m = /^e(\d+)-t\d+$/.exec(id);
    const ch = checks[id];
    if (!m || !ch || ch.status !== "unverified" || ch.sources.length) continue;
    const tipo = TIPO_DERIVADA[ch.label];
    if (!tipo) continue;
    const i = Number(m[1]);
    const j = otraEtapa(claims, i, ch.found ?? "");
    const campos = tipo === "ascenso" ? ["role", "dates"] : ["dates"];
    const base = [i, ...(j === null ? [] : [j])].flatMap((e) => campos.map((x) => `e${e}-${x}`)).filter((x) => checks[x]);
    if (!base.length) continue;
    const falsa = base.find((x) => checks[x].status === "false");
    if (falsa) {
      checks[id] = {
        ...ch,
        method: [...ch.method, `It rests on "${checks[falsa].label}", which doesn't hold; that is the problem to ask about.`],
      };
      cambio = true;
      continue;
    }
    if (!base.every((x) => checks[x].status === "verified")) continue;
    const nivel = hallazgos.find((h) => h.etapa === i && h.titulo === ch.label)?.nivel ?? "aviso";
    const sources = base.flatMap((x) => checks[x].sources).filter((s, k, a) => a.findIndex((y) => y.name === s.name && y.detail === s.detail) === k);
    const nuevo: Check = {
      ...ch,
      status: "verified",
      found: ch.found ? `Confirmed by the records: ${ch.found}` : ch.found,
      confidence: Math.min(...base.map((x) => checks[x].confidence)),
      method: [
        "Put the CV stages in order and looked for overlaps, gaps and promotions.",
        `The facts behind it are verified (${base.map((x) => checks[x].label).join("; ")}), so it is true.`,
      ],
      sources: sources.slice(0, 4),
      question: nivel === "info" ? undefined : ch.question,
    };
    checks[id] = nuevo;
    cambio = true;
  }
  return cambio ? { ...perfil, checks } : perfil;
}

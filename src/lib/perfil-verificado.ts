// Per-claim checks against the companies' HR records (evaluar.ts) for a position's candidate, to lay
// over the profile screen (profile.ts). Achievements go to the Claude judge when there is a key.
// Never throws: on any failure the profile keeps the original engine's checks.
import type { Perfil } from "@/app/candidate-profile/data";
import { aplicarAgente, iniciarAgente, puedeAgente } from "./agente";
import { conCache } from "./cache-verificaciones";
import { hayClave, juzgarLogros, revisarCv } from "./claude";
import { evaluarCv, type CheckVerificado } from "./evaluar";
import type { CandidatoPos, Posicion } from "./positions";
import { perfilDe } from "./profile";
import {
  aplicarRevision,
  criticasDeterministas,
  lineasRevisables,
  riesgoDeterminista,
  senalesAdorno,
  topeCriticas,
  type Revision,
} from "./revision";

const cache = new Map<string, CheckVerificado[]>();

export async function evaluadosDe(c: CandidatoPos): Promise<CheckVerificado[] | null> {
  // Not checked (verification off, see VERIFICAR in server.ts): nothing to lay over, no Claude call.
  if (!c.claims || c.estado !== "listo" || !c.resultado) return null;
  const clave = `${c.id}|${c.comprobado ?? c.creado}|${hayClave()}`;
  const hit = cache.get(clave);
  if (hit) return hit;
  try {
    const { checks } = await evaluarCv(c.claims, {
      personaId: c.personaId,
      juez: hayClave() ? juzgarLogros : undefined,
    });
    cache.set(clave, checks);
    return checks;
  } catch (error) {
    console.error("evaluarCv failed; showing the original checks:", error);
    return null;
  }
}

const revisiones = new Map<string, Revision>();

/** Embellishment risk and critical claims: Claude when there is a key, the signals alone otherwise. */
async function revisionDe(c: CandidatoPos, pos: Posicion, perfil: Perfil): Promise<Revision> {
  const requisitos = pos.requisitos.map((r) => `${r.critico ? "!" : ""}${r.texto}`).join("|");
  // What referees answered is part of the key: their replies re-run the review (risk and critical claims).
  const refs = (c.referentes ?? []).flatMap((ct) => ct.preguntas.map((p) => p.respuesta?.clasificacion ?? "-")).join(",");
  const clave = `${pos.id}|${c.id}|${c.comprobado ?? c.creado}|${requisitos}|${pos.enfoque ?? ""}|${hayClave()}|${refs}`;
  const hit = revisiones.get(clave);
  if (hit) return hit;

  const senales = senalesAdorno(c.claims!, pos, c.resultado?.hallazgos ?? []);
  const base = riesgoDeterminista(senales);
  const lineas = lineasRevisables(perfil);
  let r: Revision = { ...base, criticas: criticasDeterministas(lineas, pos, topeCriticas(base.riesgo)) };
  if (hayClave() && lineas.length) {
    try {
      const ids = new Set(lineas.map((l) => l.id));
      const v = await revisarCv({
        lineas,
        enfoque: pos.enfoque ?? null,
        requisitos: pos.requisitos.map((x) => ({ texto: x.texto, critico: x.critico })),
        senales,
        tope: { normal: topeCriticas("low"), alto: topeCriticas("high") },
      });
      r = { riesgo: v.riesgo, motivos: v.motivos.length ? v.motivos : base.motivos, criticas: v.criticas.filter((x) => ids.has(x.id)) };
    } catch (error) {
      console.error("CV review with Claude failed; using the signals alone:", error);
    }
  }
  revisiones.set(clave, r);
  return r;
}

/**
 * The candidate's profile with everything that runs on its own when a CV comes in: the original engine,
 * the HR records (evaluar.ts), earlier verifications (cache), and the embellishment risk with the
 * critical claims. Null when the CV hasn't been read yet.
 */
export async function perfilCompleto(c: CandidatoPos, pos: Posicion, empresa: string): Promise<Perfil | null> {
  const base = perfilDe(c, pos, empresa, await evaluadosDe(c));
  if (!base || !base.checkOrder.length || !c.claims) return base;
  // The agent's verdicts first, so the cache stores them for other CVs of the same person.
  const perfil = aplicarAgente(base, c.agente);
  const conPrevias = await conCache(perfil, c);
  try {
    return aplicarRevision(conPrevias, await revisionDe(c, pos, conPrevias));
  } catch (error) {
    console.error("CV review failed; showing the profile without it:", error);
    return conPrevias;
  }
}

/**
 * One shot on upload: as soon as a CV is checked, the verification agent starts on what's left, so the
 * recruiter finds it working (or done) when they open the profile. Never fails the upload.
 */
export async function arrancarAgente(c: CandidatoPos, pos: Posicion, empresa: string): Promise<void> {
  if (!puedeAgente(c) || c.estado !== "listo" || c.agente) return;
  try {
    const perfil = await perfilCompleto(c, pos, empresa);
    if (perfil) c.agente = await iniciarAgente(c, pos, perfil);
  } catch (error) {
    console.error("Couldn't start the verification agent on upload:", error);
  }
}

// Per-claim checks against the companies' HR records (evaluar.ts) for a position's candidate, to lay
// over the profile screen (profile.ts). Achievements go to the Claude judge when there is a key.
// Never throws: on any failure the profile keeps the original engine's checks.
import { after } from "next/server";
import type { Perfil } from "@/app/candidate-profile/data";
import { agenteGuardado, aplicarAgente, iniciarAgente, puedeAgente } from "./agente";
import { conCache } from "./cache-verificaciones";
import { hayClave, juzgarLogros, revisarCv } from "./claude";
import { evaluarCv, type CheckVerificado } from "./evaluar";
import type { CandidatoPos, Posicion } from "./positions";
import { perfilDe } from "./profile";
import { prepararContactos } from "./referentes";
import { combinarResultado, resolverDerivadas } from "./resultado-combinado";
import { modificar } from "./store";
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

// Claude calls already running in the background, by key, so opening a page twice doesn't ask twice.
const refrescando = new Set<string>();

/**
 * Runs `trabajo` after the response (next/server's after), so a page never waits for Claude: it shows what
 * was saved last and the fresh answer is there the next time. Outside a request it just runs detached.
 */
function refrescar(clave: string, trabajo: () => Promise<unknown>) {
  if (refrescando.has(clave)) return;
  refrescando.add(clave);
  const correr = () =>
    trabajo()
      .catch((error) => console.error("Background refresh of the profile failed:", error))
      .finally(() => refrescando.delete(clave));
  try {
    after(correr);
  } catch {
    void correr();
  }
}

/**
 * Keeps what Claude answered on the candidate itself (and in the store), so the next time the profile
 * opens — on this server or another — it's read back instead of asked again. Never fails the profile.
 */
async function recordar(c: CandidatoPos, pos: Posicion, memo: NonNullable<CandidatoPos["memo"]>) {
  c.memo = { ...c.memo, ...memo };
  if (process.env.NODE_TEST_CONTEXT) return;
  try {
    await modificar((ps) => {
      const x = ps.find((p) => p.id === pos.id)?.candidatos.find((y) => y.id === c.id);
      if (x) x.memo = { ...x.memo, ...memo };
    });
  } catch (error) {
    console.error("Couldn't save the profile's checks; they'll be asked again next time:", error);
  }
}

async function evaluadosDe(c: CandidatoPos, pos: Posicion, sinEsperar = false): Promise<CheckVerificado[] | null> {
  // Not checked (verification off, see VERIFICAR in server.ts): nothing to lay over, no Claude call.
  if (!c.claims || c.estado !== "listo" || !c.resultado) return null;
  const clave = `${c.id}|${c.comprobado ?? c.creado}|${hayClave()}`;
  if (c.memo?.evaluados?.clave === clave) return c.memo.evaluados.checks;
  const hit = cache.get(clave);
  if (hit) return hit;
  // A page doesn't wait: the last saved checks (or the original ones) now, Claude's in the background.
  if (sinEsperar) {
    refrescar(`evaluados|${clave}`, () => evaluadosDe(c, pos));
    return c.memo?.evaluados?.checks ?? null;
  }
  try {
    const { checks } = await evaluarCv(c.claims, {
      personaId: c.personaId,
      juez: hayClave() ? juzgarLogros : undefined,
    });
    cache.set(clave, checks);
    await recordar(c, pos, { evaluados: { clave, checks } });
    return checks;
  } catch (error) {
    console.error("evaluarCv failed; showing the original checks:", error);
    return null;
  }
}

const revisiones = new Map<string, Revision>();

/** Embellishment risk and critical claims: Claude when there is a key, the signals alone otherwise. */
async function revisionDe(c: CandidatoPos, pos: Posicion, perfil: Perfil, sinEsperar = false): Promise<Revision> {
  const requisitos = pos.requisitos.map((r) => `${r.critico ? "!" : ""}${r.texto}`).join("|");
  // What referees answered is part of the key: their replies re-run the review (risk and critical claims).
  const refs = (c.referentes ?? []).flatMap((ct) => ct.preguntas.map((p) => p.respuesta?.clasificacion ?? "-")).join(",");
  // So is the agent finishing: its verdicts change the lines the review reads.
  const clave = `${pos.id}|${c.id}|${c.comprobado ?? c.creado}|${requisitos}|${pos.enfoque ?? ""}|${hayClave()}|${refs}|${c.agente?.estado ?? "-"}`;
  if (c.memo?.revision?.clave === clave) return c.memo.revision.r;
  const hit = revisiones.get(clave);
  if (hit) return hit;
  let fiable = true;

  const senales = senalesAdorno(c.claims!, pos, c.resultado?.hallazgos ?? []);
  const base = riesgoDeterminista(senales);
  const lineas = lineasRevisables(perfil);
  let r: Revision = { ...base, criticas: criticasDeterministas(lineas, pos, topeCriticas(base.riesgo)) };
  // A page doesn't wait for Claude: the last saved review (or the signals alone) now, the new one after.
  if (sinEsperar && hayClave() && lineas.length) {
    refrescar(`revision|${clave}`, () => revisionDe(c, pos, perfil));
    return c.memo?.revision?.r ?? r;
  }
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
      fiable = false;
    }
  }
  revisiones.set(clave, r);
  // A fallback after a failed call isn't saved: the next opening tries Claude again.
  if (fiable) await recordar(c, pos, { revision: { clave, r } });
  return r;
}

/**
 * The candidate's profile with everything that runs on its own when a CV comes in: the original engine,
 * the HR records (evaluar.ts), earlier verifications (cache), and the embellishment risk with the
 * critical claims. Null when the CV hasn't been read yet. `sinEsperar` (pages): never wait for Claude; what
 * changed since the last answer is asked in the background and shows on the next opening.
 */
export async function perfilCompleto(c: CandidatoPos, pos: Posicion, empresa: string, { sinEsperar = false } = {}): Promise<Perfil | null> {
  const base = perfilDe(c, pos, empresa, await evaluadosDe(c, pos, sinEsperar));
  if (!base || !base.checkOrder.length || !c.claims) return base;
  // The agent's verdicts first, so the cache stores them for other CVs of the same person.
  const perfil = aplicarAgente(base, c.agente);
  // Overlaps, gaps and promotions follow from the dates and titles once those are settled.
  const conPrevias = resolverDerivadas(await conCache(perfil, c), c.claims, c.resultado?.hallazgos ?? []);
  let completo = conPrevias;
  try {
    completo = aplicarRevision(conPrevias, await revisionDe(c, pos, conPrevias, sinEsperar));
  } catch (error) {
    console.error("CV review failed; showing the profile without it:", error);
  }
  return conPlanReferentes(completo, c, empresa);
}

/**
 * Whether there is anyone to ask, and about what, before anybody presses the button: the same pick the
 * reference check makes (prepararContactos). Only while it hasn't been asked: afterwards the round is there.
 */
function conPlanReferentes(perfil: Perfil, c: CandidatoPos, empresa: string): Perfil {
  if (c.referentes?.length) return perfil;
  try {
    const contactos = prepararContactos(c, perfil, empresa);
    const criticos = contactos.some((ct) => ct.preguntas.some((p) => perfil.checks[p.checkId]?.critical));
    return { ...perfil, referentes: { aPreguntar: contactos.length, criticos } };
  } catch (error) {
    console.error("Couldn't work out who the reference check would ask:", error);
    return perfil;
  }
}

/**
 * Stores on `c.resultado` the score and verdict from the full profile (records, agent, referees), so
 * the list, the dashboard and the MCP see the same thing as the profile. Returns the profile.
 */
export async function recalcularResultado(c: CandidatoPos, pos: Posicion, empresa: string): Promise<Perfil | null> {
  if (!c.resultado) return null;
  try {
    const perfil = await perfilCompleto(c, pos, empresa);
    if (perfil) c.resultado = combinarResultado(c.resultado, perfil);
    return perfil;
  } catch (error) {
    console.error("Couldn't recompute the overall verdict; keeping the original one:", error);
    return null;
  }
}

/**
 * One shot on upload: as soon as a CV is checked, the verification agent starts on what's left, so the
 * recruiter finds it working (or done) when they open the profile; with `enCurso` sessions already
 * running it is queued, and starts when its profile asks again. Then the overall verdict is
 * recomputed from the full profile (with a saved run, that already includes the agent). Never fails the upload.
 */
export async function arrancarAgente(c: CandidatoPos, pos: Posicion, empresa: string, enCurso = 0): Promise<void> {
  if (c.estado !== "listo") return;
  if (puedeAgente(c) && !c.agente) {
    try {
      const perfil = await perfilCompleto(c, pos, empresa);
      if (perfil) c.agente = await iniciarAgente(c, pos, perfil, enCurso);
    } catch (error) {
      console.error("Couldn't start the verification agent on upload:", error);
    }
  }
  await recalcularResultado(c, pos, empresa);
}

/**
 * The sample candidates' overall verdict from their full profile, with no network and no Claude: the HR
 * records and the agent's saved run (data/agente-guardado.json) when there is one. For the positions the
 * app starts with, so the list matches the profiles from the first load.
 */
export async function combinarEjemplos(posiciones: Posicion[]): Promise<Posicion[]> {
  for (const pos of posiciones)
    for (const c of pos.candidatos) {
      if (!c.claims || !c.resultado || c.estado !== "listo") continue;
      try {
        const { checks } = await evaluarCv(c.claims, { personaId: c.personaId });
        const base = perfilDe(c, pos, "", checks);
        if (!base) continue;
        const perfil = resolverDerivadas(aplicarAgente(base, c.agente ?? agenteGuardado(c)), c.claims, c.resultado.hallazgos);
        c.resultado = combinarResultado(c.resultado, perfil);
      } catch (error) {
        console.error(`Couldn't combine the verdict of sample candidate ${c.id}:`, error);
      }
    }
  return posiciones;
}

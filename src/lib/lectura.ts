// Reading a new candidate's CV after the response: an upload or an applicant brought from an ATS is saved
// at once ("comprobando") and the recruiter lands on its profile, which shows the read live. Here the read
// (one Claude call), the second duplicate check, the agent's start and the final save.
import { after } from "next/server";
import { sesionesEnCurso } from "@/lib/agente";
import { duplicadoDe } from "@/lib/dedup";
import { arrancarAgente } from "@/lib/perfil-verificado";
import type { CandidatoPos } from "@/lib/positions";
import { buscar, mensajeError } from "@/lib/server";
import { listar, modificar, obtener } from "@/lib/store";

// Each read is one Claude call: a few at a time, the rest wait their turn (several CVs at once).
const A_LA_VEZ = 3;
let enCurso = 0;
const turno: (() => void)[] = [];

async function porTurno<T>(f: () => Promise<T>): Promise<T> {
  if (enCurso >= A_LA_VEZ) await new Promise<void>((r) => turno.push(r));
  enCurso++;
  try {
    return await f();
  } finally {
    enCurso--;
    turno.shift()?.();
  }
}

/** Runs `trabajo` after the response (next/server's after); outside a request it just runs detached. */
export function despues(trabajo: () => Promise<unknown>) {
  const correr = () => trabajo().catch((e) => console.error("Reading a CV in the background failed:", e));
  try {
    after(correr);
  } catch {
    void correr();
  }
}

/**
 * Reads the candidate's CV with `leer` (which fills in `c`, or throws), checks it and starts the agent; saved
 * at the end, or with the error that stopped it. If the read shows the same person already in the position,
 * the new one is dropped and the one that was there is answered with `duplicado`.
 */
export async function leerYComprobar(
  posId: string,
  c: CandidatoPos,
  leer: () => Promise<unknown>,
  nombreEmpresa: string,
): Promise<{ candidato: CandidatoPos; duplicado?: boolean }> {
  try {
    await porTurno(leer);
  } catch (e) {
    c.estado = "error";
    c.error = mensajeError(e);
  }
  const pos = await obtener(posId);
  // Removed meanwhile (the recruiter deleted it): nothing to save.
  if (!pos?.candidatos.some((x) => x.id === c.id)) return { candidato: c };
  const mismo = c.estado === "error" ? null : duplicadoDe(pos.candidatos.filter((x) => x.id !== c.id), c);
  if (mismo) {
    await modificar((ps) => {
      const p = buscar(ps, posId);
      p.candidatos = p.candidatos.filter((x) => x.id !== c.id);
    });
    return { candidato: mismo, duplicado: true };
  }
  const guardar = () =>
    modificar((ps) => {
      const p = buscar(ps, posId);
      const i = p.candidatos.findIndex((x) => x.id === c.id);
      if (i >= 0) p.candidatos[i] = structuredClone(c);
      return c;
    });
  if (c.estado === "error") return { candidato: await guardar() };
  // Saved as soon as it's read, so the profile shows the claims at once; the agent starts right after,
  // and the profile follows it live ("Starting the verification agent").
  await guardar();
  await arrancarAgente(c, pos, nombreEmpresa, sesionesEnCurso(await listar(), c.id));
  return { candidato: await guardar() };
}

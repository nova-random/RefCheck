// The browser's copy of the candidates it added or checked, in localStorage.
// Why: on Vercel without Redis (see kv.ts) each request can land on another machine with its own /tmp,
// so the candidate saved by the upload may be unknown to the next page. With this copy the position
// still lists it and its profile is built from it (POST …/candidates/[cid]/profile).
import type { CandidatoPos } from "./positions";

const CLAVE = "fast-check:candidatos";

type Copia = Record<string, Record<string, CandidatoPos>>; // posId → cid → candidate

function leer(): Copia {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(localStorage.getItem(CLAVE) ?? "{}") as Copia;
  } catch {
    return {};
  }
}

export function guardarCandidatos(posId: string, cs: CandidatoPos[]) {
  if (typeof window === "undefined" || !cs.length) return;
  const copia = leer();
  copia[posId] = { ...copia[posId] };
  for (const c of cs) copia[posId][c.id] = c;
  try {
    localStorage.setItem(CLAVE, JSON.stringify(copia));
  } catch {
    // Full or blocked storage: the app still works, just without the copy.
  }
}

export function candidatoGuardado(posId: string, cid: string): CandidatoPos | null {
  return leer()[posId]?.[cid] ?? null;
}

/** The server's candidates plus the ones only this browser has. */
export function conGuardados(posId: string, servidor: CandidatoPos[]): CandidatoPos[] {
  const ids = new Set(servidor.map((c) => c.id));
  const solo = Object.values(leer()[posId] ?? {}).filter((c) => !ids.has(c.id));
  return [...solo, ...servidor];
}

export function olvidar() {
  if (typeof window !== "undefined") localStorage.removeItem(CLAVE);
}

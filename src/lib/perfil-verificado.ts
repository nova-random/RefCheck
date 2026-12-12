// Per-claim checks against the companies' HR records (evaluar.ts) for a position's candidate, to lay
// over the profile screen (profile.ts). Achievements go to the Claude judge when there is a key.
// Never throws: on any failure the profile keeps the original engine's checks.
import { hayClave, juzgarLogros } from "./claude";
import { evaluarCv, type CheckVerificado } from "./evaluar";
import type { CandidatoPos } from "./positions";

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

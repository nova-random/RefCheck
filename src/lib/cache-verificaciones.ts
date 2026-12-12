// Verifications already done, reused across CVs and companies (flujo_verificacion.md, step 2):
// before spending on the agent, look up whether the same claim of the same person was settled before.
// Key: person + company + type of claim + what the CV says. Verified or false results are reused as
// they are; doubtful ones only for 7 days; "not verified" is never stored.
// Storage: the `verificaciones` table in Supabase (server only, service role key) when it is set up,
// otherwise the app's JSON store (kv.ts: Redis or files).
import type { Check, Perfil, Source, Status } from "@/app/candidate-profile/data";
import { normalizar } from "./data";
import { guardarJson, leerJson } from "./kv";
import type { CandidatoPos } from "./positions";

export interface EntradaCache {
  estado: Exclude<Status, "unverified">;
  found: string | null;
  sources: Source[];
  confidence: number;
  en: string;
}

const DIAS_DUDOSO = 7;
const DOC = "verificaciones";

const URL_SB = process.env.SUPABASE_URL?.replace(/\/$/, "");
const SECRETA = process.env.SUPABASE_SERVICE_ROLE_KEY;
const hayTabla = Boolean(URL_SB && SECRETA);

/** The key of one claim of one person, or null for claims we don't share (the simulated public footprint). */
export function claveLinea(c: Pick<CandidatoPos, "claims" | "personaId" | "resultado" | "nombre">, id: string, check: Pick<Check, "claimed">): string | null {
  const claims = c.claims;
  if (!claims || id.startsWith("pub-")) return null;
  const persona = c.resultado?.candidato?.persona_id ?? c.personaId ?? normalizar(claims.nombre || c.nombre);
  if (!persona) return null;
  const m = /^e(\d+)-(co|role|dates)$/.exec(id);
  const empresa = m ? normalizar(claims.experiencias[Number(m[1])]?.empresa ?? "") : "";
  const tipo = m ? m[2] : id.replace(/[-_]?\d+$/, "");
  return [persona, empresa, tipo, normalizar(check.claimed)].join("|");
}

/** Whether a stored result should replace what this run found. Fresh data with a verdict always wins. */
export function usarCache(actual: Pick<Check, "status">, e: EntradaCache, ahora = new Date()): boolean {
  if (actual.status !== "unverified") return false;
  if (e.estado === "verified" || e.estado === "false") return true;
  return ahora.getTime() - Date.parse(e.en) < DIAS_DUDOSO * 86_400_000;
}

// —— storage ——

async function rest(ruta: string, init: RequestInit = {}) {
  const res = await fetch(`${URL_SB}/rest/v1/${ruta}`, {
    ...init,
    headers: { apikey: SECRETA!, Authorization: `Bearer ${SECRETA}`, "Content-Type": "application/json", ...init.headers },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Supabase ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res;
}

async function leer(claves: string[]): Promise<Map<string, EntradaCache>> {
  const out = new Map<string, EntradaCache>();
  if (!claves.length) return out;
  if (hayTabla) {
    const lista = `(${claves.map((k) => `"${k.replace(/["\\]/g, "\\$&")}"`).join(",")})`;
    const filas = (await (await rest(`verificaciones?select=clave,datos&clave=in.${encodeURIComponent(lista)}`)).json()) as { clave: string; datos: EntradaCache }[];
    for (const f of filas) out.set(f.clave, f.datos);
    return out;
  }
  const doc = (await leerJson<Record<string, EntradaCache>>(DOC)) ?? {};
  for (const k of claves) if (doc[k]) out.set(k, doc[k]);
  return out;
}

async function guardar(entradas: Map<string, EntradaCache>) {
  if (!entradas.size) return;
  if (hayTabla) {
    const filas = [...entradas].map(([clave, datos]) => ({ clave, estado: datos.estado, datos, actualizado: datos.en }));
    await rest("verificaciones?on_conflict=clave", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify(filas),
    });
    return;
  }
  const doc = (await leerJson<Record<string, EntradaCache>>(DOC)) ?? {};
  for (const [k, v] of entradas) doc[k] = v;
  await guardarJson(DOC, doc);
}

// —— onto the profile ——

/**
 * Fills claims this run couldn't settle with what an earlier verification found, then stores what this
 * run settled. Never throws: without the cache the profile is the same as before.
 */
export async function conCache(perfil: Perfil, c: CandidatoPos): Promise<Perfil> {
  // Tests stay independent of each other and of earlier runs (node --test sets this in its workers).
  if (process.env.NODE_TEST_CONTEXT) return perfil;
  try {
    const claves = new Map<string, string>();
    for (const id of perfil.checkOrder) {
      const k = claveLinea(c, id, perfil.checks[id]);
      if (k) claves.set(id, k);
    }
    const previas = await leer([...new Set(claves.values())]);
    const checks = { ...perfil.checks };
    const reutilizadas = new Set<string>();
    for (const [id, k] of claves) {
      const e = previas.get(k);
      if (!e || !usarCache(checks[id], e)) continue;
      reutilizadas.add(id);
      checks[id] = {
        ...checks[id],
        status: e.estado,
        found: e.found,
        confidence: e.confidence,
        sources: e.sources,
        method: [`Reused a verification of this same claim from ${e.en.slice(0, 10)}.`, ...checks[id].method],
      };
    }

    // Store what this run settled with evidence (not what it just reused: that would keep it fresh forever).
    const nuevas = new Map<string, EntradaCache>();
    const en = new Date().toISOString();
    for (const [id, k] of claves) {
      const ch = checks[id];
      if (reutilizadas.has(id) || ch.status === "unverified" || !ch.sources.length) continue;
      const antes = previas.get(k);
      if (antes && antes.estado === ch.status && antes.found === ch.found) continue; // nothing new to store
      nuevas.set(k, { estado: ch.status, found: ch.found, sources: ch.sources, confidence: ch.confidence, en });
    }
    await guardar(nuevas);
    return { ...perfil, checks };
  } catch (error) {
    console.error("Verification cache unavailable; using this run's results only:", error);
    return perfil;
  }
}

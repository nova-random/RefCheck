// Postings already read from a platform, kept so the same account is not read again every time (LinkedIn
// and InfoJobs go through Apify: each read takes up to a minute and costs credit). They are public
// postings, so one company's read serves any other that asks for the same account.
// Key: platform + account as typed (normalised). Only real reads that found something are kept, for 7 days;
// "Read again" in the import page skips what is kept and replaces it.
// Storage: the `importaciones` table in Supabase (server only, service role key) when it is set up,
// otherwise the app's JSON store (kv.ts: Redis or files), one document per account.
import type { ResultadoPlataforma } from "./job-boards";
import { guardarJson, leerJson } from "./kv";

/** A platform's result, with when it was read if it comes from an earlier read. */
export type ResultadoRecordado = ResultadoPlataforma & { guardada?: string };

interface Guardada {
  resultado: ResultadoPlataforma;
  en: string;
}

const DIAS = 7;

const URL_SB = process.env.SUPABASE_URL?.replace(/\/$/, "");
const SECRETA = process.env.SUPABASE_SERVICE_ROLE_KEY;
const hayTabla = Boolean(URL_SB && SECRETA);

/** The same account however it was typed: with or without https, www, a trailing slash or capitals. */
export function claveImportacion(plataforma: string, cuenta: string): string {
  const c = cuenta
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/[?#].*$/, "")
    .replace(/\/+$/, "");
  return `${plataforma}|${c}`;
}

export function vigente(en: string, ahora = new Date()): boolean {
  const t = Date.parse(en);
  return Number.isFinite(t) && ahora.getTime() - t < DIAS * 86_400_000;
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

const documento = (clave: string) => `importacion-${clave.replace(/[^a-z0-9]+/g, "-").slice(0, 120)}`;

async function leer(clave: string): Promise<Guardada | null> {
  if (hayTabla) {
    const filas = (await (await rest(`importaciones?select=datos,actualizado&clave=eq.${encodeURIComponent(clave)}`)).json()) as {
      datos: ResultadoPlataforma;
      actualizado: string;
    }[];
    return filas[0] ? { resultado: filas[0].datos, en: filas[0].actualizado } : null;
  }
  return leerJson<Guardada>(documento(clave));
}

async function guardar(clave: string, g: Guardada) {
  if (hayTabla) {
    await rest("importaciones?on_conflict=clave", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify([{ clave, datos: g.resultado, actualizado: g.en }]),
    });
    return;
  }
  await guardarJson(documento(clave), g);
}

/**
 * What `traer` reads, or what an earlier read of the same account found if it is still fresh.
 * `releer` skips what is kept. Never fails because of the cache: without it, every read is a fresh one.
 */
export async function recordarImportacion(
  plataforma: ResultadoPlataforma["plataforma"],
  cuenta: string,
  traer: () => Promise<ResultadoPlataforma>,
  releer = false,
): Promise<ResultadoRecordado> {
  // Tests stay independent of each other and of earlier runs (node --test sets this in its workers).
  if (process.env.NODE_TEST_CONTEXT) return traer();
  const clave = claveImportacion(plataforma, cuenta);
  if (!releer) {
    try {
      const g = await leer(clave);
      if (g && vigente(g.en) && g.resultado.ofertas?.length) return { ...g.resultado, cuenta, guardada: g.en };
    } catch (error) {
      console.error("Import cache unavailable; reading the platform:", error);
    }
  }
  const resultado = await traer();
  // Simulated results depend on the company's other postings, and an empty or failed read may be a typo or a bad day.
  if (resultado.modo === "real" && !resultado.error && resultado.ofertas.length) {
    try {
      await guardar(clave, { resultado, en: new Date().toISOString() });
    } catch (error) {
      console.error("Couldn't keep this import for next time:", error);
    }
  }
  return resultado;
}

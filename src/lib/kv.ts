// Where the app keeps its JSON documents (positions, company), wherever it runs:
// - Supabase (supabase.ts), when SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set: real tables.
// - Upstash Redis (Vercel Marketplace → Storage → Upstash Redis), when its REST variables are set: the only
//   option that works on Vercel, where every request may run on a different machine with a read-only disk.
// - Otherwise files: store/ in the project locally, /tmp on Vercel (works only while one instance stays warm).
// The Redis REST API is plain HTTPS, so there is no client library to install.
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Empresa } from "./company";
import type { Posicion } from "./positions";
import { guardarEmpresa, guardarPosiciones, haySupabase, leerEmpresa, leerPosiciones } from "./supabase";

const URL_KV = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
const TOKEN_KV = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
const PREFIJO = "fast-check:";

/**
 * Whether every request sees the same data: a database, Redis, or local files on one server. Only files on
 * Vercel (/tmp per machine) aren't, and that's the one case the browser's own copy (copy.ts) is for.
 */
export const almacenCompartido = haySupabase || Boolean(URL_KV && TOKEN_KV) || !process.env.VERCEL;

const CARPETA = process.env.VERCEL ? path.join("/tmp", "fast-check") : path.join(process.cwd(), "store");

async function redis(cmd: string[]): Promise<unknown> {
  const res = await fetch(URL_KV!, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN_KV}`, "Content-Type": "application/json" },
    body: JSON.stringify(cmd),
    cache: "no-store",
  });
  const d = (await res.json()) as { result?: unknown; error?: string };
  if (!res.ok || d.error) throw new Error(`Redis: ${d.error ?? res.status}`);
  return d.result;
}

/** The document called `nombre`, or null if it was never saved. */
export async function leerJson<T>(nombre: string): Promise<T | null> {
  if (haySupabase && nombre === "positions") return (await leerPosiciones()) as T | null;
  if (haySupabase && nombre === "company") return (await leerEmpresa()) as T | null;
  if (URL_KV && TOKEN_KV) {
    const v = await redis(["GET", PREFIJO + nombre]);
    return typeof v === "string" ? (JSON.parse(v) as T) : null;
  }
  try {
    return JSON.parse(await readFile(path.join(CARPETA, `${nombre}.json`), "utf8")) as T;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw e;
  }
}

export async function guardarJson(nombre: string, valor: unknown): Promise<void> {
  if (haySupabase && nombre === "positions") return guardarPosiciones(valor as Posicion[]);
  if (haySupabase && nombre === "company") return guardarEmpresa(valor as Empresa);
  const texto = `${JSON.stringify(valor, null, 2)}\n`;
  if (URL_KV && TOKEN_KV) {
    await redis(["SET", PREFIJO + nombre, texto]);
    return;
  }
  await mkdir(CARPETA, { recursive: true });
  const fichero = path.join(CARPETA, `${nombre}.json`);
  const tmp = `${fichero}.${process.pid}.tmp`;
  await writeFile(tmp, texto);
  await rename(tmp, fichero); // atomic: a crash never leaves half a file
}

/** Which backend is in use, for logs and the reset endpoint. */
export const almacen = haySupabase ? "supabase" : URL_KV && TOKEN_KV ? "redis" : process.env.VERCEL ? "tmp" : "ficheros";

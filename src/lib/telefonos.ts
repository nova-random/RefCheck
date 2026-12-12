// The phone numbers of referees we may call, by the referee's persona_id. They are real people's numbers, so they
// live only in the database, never in git: the `telefonos_contacto` table in Supabase (server only, service role
// key), or locally store/telefonos.json (git-ignored). Change one with `npm run telefono -- R201 +34 600 111 222`.
// Only numbers stored here are ever called (lib/llamada.ts).
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const URL_SB = process.env.SUPABASE_URL?.replace(/\/$/, "");
const SECRETA = process.env.SUPABASE_SERVICE_ROLE_KEY;
const hayTabla = Boolean(URL_SB && SECRETA);
const FICHERO = path.join(process.cwd(), "store", "telefonos.json");

export interface TelefonoContacto {
  persona_id: string;
  nombre: string;
  telefono: string;
}

async function rest(ruta: string, init: RequestInit = {}) {
  const res = await fetch(`${URL_SB}/rest/v1/${ruta}`, {
    ...init,
    headers: { apikey: SECRETA!, Authorization: `Bearer ${SECRETA}`, "Content-Type": "application/json", ...init.headers },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Supabase ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res;
}

async function local(): Promise<Record<string, TelefonoContacto>> {
  try {
    return JSON.parse(await readFile(FICHERO, "utf8")) as Record<string, TelefonoContacto>;
  } catch {
    return {};
  }
}

/** The numbers we have for these people, by persona_id. Never throws: without a number there is simply no call. */
export async function telefonosDe(personas: string[]): Promise<Map<string, string>> {
  const ids = [...new Set(personas.filter((p) => /^[\w:.-]+$/.test(p)))];
  const out = new Map<string, string>();
  if (!ids.length) return out;
  try {
    const filas = hayTabla
      ? ((await (await rest(`telefonos_contacto?select=persona_id,nombre,telefono&persona_id=in.(${ids.map((i) => `"${i}"`).join(",")})`)).json()) as TelefonoContacto[])
      : Object.values(await local()).filter((t) => ids.includes(t.persona_id));
    for (const f of filas) out.set(f.persona_id, f.telefono);
  } catch (e) {
    console.error("Couldn't read the referees' phone numbers:", e);
  }
  return out;
}

/** Saves (or replaces) the number of one person. */
export async function guardarTelefono(t: TelefonoContacto): Promise<"supabase" | "local"> {
  if (hayTabla) {
    await rest("telefonos_contacto?on_conflict=persona_id", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates" },
      body: JSON.stringify({ ...t, actualizado: new Date().toISOString() }),
    });
    return "supabase";
  }
  const todos = await local();
  todos[t.persona_id] = t;
  await writeFile(FICHERO, JSON.stringify(todos, null, 2));
  return "local";
}

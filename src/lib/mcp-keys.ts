// Personal keys for the MCP server (/api/mcp). A key is `rc_` + 32 random bytes (`fc_` in keys made before the
// rename to RefCheck, which still work); only its SHA-256 is stored
// (table mcp_keys, migration 0005). To answer an MCP request the server looks the hash up with the service
// role, then opens a normal Supabase session for that same user (magic link generated and verified on the
// server, nothing is e-mailed), so every query still goes through RLS and sees only that user's company.
import { createHash, randomBytes } from "node:crypto";
import { hayCuentas } from "./auth";

const URL_SB = process.env.SUPABASE_URL?.replace(/\/$/, "");
const PUBLICA = process.env.SUPABASE_PUBLISHABLE_KEY;
const SECRETA = process.env.SUPABASE_SERVICE_ROLE_KEY;

export const nuevaClave = () => `rc_${randomBytes(32).toString("base64url")}`;
export const hashClave = (clave: string) => createHash("sha256").update(clave).digest("hex");
/** What the app shows to tell keys apart: the first characters, never the whole key. */
export const prefijoClave = (clave: string) => `${clave.slice(0, 7)}…`;

/** Headers for server-only calls with the service role. */
export const admin = () => ({ apikey: SECRETA!, Authorization: `Bearer ${SECRETA}`, "Content-Type": "application/json" });

export async function json<T>(res: Response, que: string): Promise<T> {
  if (!res.ok) throw new Error(`${que}: Supabase ${res.status}`);
  return (await res.json()) as T;
}

/** A fresh session (access token) for this user, without their password. */
async function sesionPara(userId: string): Promise<{ token: string; caduca: number }> {
  const usuario = await json<{ email: string }>(await fetch(`${URL_SB}/auth/v1/admin/users/${userId}`, { headers: admin(), cache: "no-store" }), "user");
  const enlace = await json<{ hashed_token: string }>(
    await fetch(`${URL_SB}/auth/v1/admin/generate_link`, {
      method: "POST",
      headers: admin(),
      body: JSON.stringify({ type: "magiclink", email: usuario.email }),
      cache: "no-store",
    }),
    "link",
  );
  const s = await json<{ access_token: string; expires_in: number }>(
    await fetch(`${URL_SB}/auth/v1/verify`, {
      method: "POST",
      headers: { apikey: PUBLICA!, "Content-Type": "application/json" },
      body: JSON.stringify({ type: "magiclink", token_hash: enlace.hashed_token }),
      cache: "no-store",
    }),
    "session",
  );
  return { token: s.access_token, caduca: Date.now() + s.expires_in * 1000 };
}

// One session per user, reused until a minute before it runs out (per server instance). The key itself is
// looked up on every request, so revoking it cuts access at once.
const sesiones = new Map<string, { token: string; caduca: number }>();

/** The access token to use for an MCP request carrying this key, or null if the key isn't valid. */
export async function sesionDeClave(clave: string): Promise<string | null> {
  if (!hayCuentas || !/^(?:rc|fc)_[\w-]{20,}$/.test(clave)) return null;
  const [fila] = await json<{ id: string; user_id: string; usada: string | null }[]>(
    await fetch(`${URL_SB}/rest/v1/mcp_keys?select=id,user_id,usada&hash=eq.${hashClave(clave)}`, { headers: admin(), cache: "no-store" }),
    "key",
  );
  if (!fila) return null;

  let s = sesiones.get(fila.user_id);
  if (!s || s.caduca < Date.now() + 60_000) {
    s = await sesionPara(fila.user_id);
    sesiones.set(fila.user_id, s);
  }
  // "Last used", at most once a minute.
  if (!fila.usada || Date.parse(fila.usada) < Date.now() - 60_000)
    void fetch(`${URL_SB}/rest/v1/mcp_keys?id=eq.${fila.id}`, {
      method: "PATCH",
      headers: admin(),
      body: JSON.stringify({ usada: new Date().toISOString() }),
    }).catch(() => {});
  return s.token;
}

/** Creates a key for this user (used by OAuth: the access token an assistant gets is a key). */
export async function claveParaUsuario(userId: string, nombre: string): Promise<string> {
  const clave = nuevaClave();
  const res = await fetch(`${URL_SB}/rest/v1/mcp_keys`, {
    method: "POST",
    headers: admin(),
    body: JSON.stringify({ user_id: userId, nombre: nombre.slice(0, 60), hash: hashClave(clave), prefijo: prefijoClave(clave) }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`key: Supabase ${res.status}`);
  return clave;
}

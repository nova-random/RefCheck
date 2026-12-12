// OAuth 2.1 for the MCP server (authorization code + PKCE, dynamic client registration), so an assistant
// connects by sending the recruiter to a sign-in page instead of asking them to paste a key.
// The access token it gets is an mcp_keys key named after the assistant (see mcp-keys.ts): the same path
// /api/mcp already checks, listed and revocable in "Connect AI". Tables in migration 0006.
import { createHash, randomBytes } from "node:crypto";
import { admin, claveParaUsuario, hashClave, json } from "./mcp-keys";

const URL_SB = process.env.SUPABASE_URL?.replace(/\/$/, "");
const rest = (ruta: string) => `${URL_SB}/rest/v1/${ruta}`;

export interface ClienteOAuth {
  id: string;
  nombre: string;
  redirect_uris: string[];
}

/** Where an assistant may send the sign-in back: https, a local port, or an app's own scheme (cursor://, vscode://). */
export function redireccionValida(uri: string): boolean {
  try {
    const u = new URL(uri);
    if (["javascript:", "data:", "file:", "blob:"].includes(u.protocol)) return false;
    if (u.protocol === "http:") return ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname);
    return !u.hash;
  } catch {
    return false;
  }
}

/** Metadata for /.well-known/oauth-authorization-server (RFC 8414). */
export function metadatosServidor(origen: string) {
  return {
    issuer: origen,
    authorization_endpoint: `${origen}/oauth/authorize`,
    token_endpoint: `${origen}/api/oauth/token`,
    registration_endpoint: `${origen}/api/oauth/register`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
    scopes_supported: ["fastcheck"],
    service_documentation: `${origen}/connect`,
  };
}

/** Metadata for /.well-known/oauth-protected-resource (RFC 9728). */
export function metadatosRecurso(origen: string) {
  return {
    resource: `${origen}/api/mcp`,
    authorization_servers: [origen],
    bearer_methods_supported: ["header"],
    scopes_supported: ["fastcheck"],
    resource_name: "Fast check",
  };
}

export async function registrarCliente(nombre: string, redirectUris: string[]): Promise<ClienteOAuth> {
  const cliente = { id: `fcc_${randomBytes(16).toString("base64url")}`, nombre: nombre.trim().slice(0, 80) || "AI assistant", redirect_uris: redirectUris };
  const res = await fetch(rest("oauth_clients"), { method: "POST", headers: admin(), body: JSON.stringify(cliente), cache: "no-store" });
  if (!res.ok) throw new Error(`client: Supabase ${res.status}`);
  return cliente;
}

export async function leerCliente(id: string): Promise<ClienteOAuth | null> {
  if (!/^fcc_[\w-]{10,}$/.test(id)) return null;
  const [c] = await json<ClienteOAuth[]>(await fetch(rest(`oauth_clients?select=id,nombre,redirect_uris&id=eq.${id}`), { headers: admin(), cache: "no-store" }), "client");
  return c ?? null;
}

/** A one-time code for this user, valid for 5 minutes. */
export async function crearCodigo(d: { clientId: string; userId: string; redirectUri: string; challenge: string }): Promise<string> {
  const codigo = randomBytes(32).toString("base64url");
  const res = await fetch(rest("oauth_codes"), {
    method: "POST",
    headers: admin(),
    body: JSON.stringify({
      hash: hashClave(codigo),
      client_id: d.clientId,
      user_id: d.userId,
      redirect_uri: d.redirectUri,
      challenge: d.challenge,
      caduca: new Date(Date.now() + 5 * 60_000).toISOString(),
    }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`code: Supabase ${res.status}`);
  return codigo;
}

export class ErrorOAuth extends Error {
  constructor(
    public codigo: "invalid_request" | "invalid_grant" | "invalid_client" | "unsupported_grant_type",
    mensaje: string,
  ) {
    super(mensaje);
  }
}

/** Trades a code for an access token (a new key named after the assistant). The code works once. */
export async function canjearCodigo(d: { codigo: string; clientId: string; redirectUri: string; verifier: string }): Promise<string> {
  const hash = hashClave(d.codigo);
  // Mark it used and read it in one step, so the same code can't be traded twice.
  const [c] = await json<{ client_id: string; user_id: string; redirect_uri: string; challenge: string; caduca: string }[]>(
    await fetch(rest(`oauth_codes?hash=eq.${hash}&usado=eq.false&select=client_id,user_id,redirect_uri,challenge,caduca`), {
      method: "PATCH",
      headers: { ...admin(), Prefer: "return=representation" },
      body: JSON.stringify({ usado: true }),
      cache: "no-store",
    }),
    "code",
  );
  if (!c) throw new ErrorOAuth("invalid_grant", "The code isn't valid or was already used.");
  if (Date.parse(c.caduca) < Date.now()) throw new ErrorOAuth("invalid_grant", "The code expired. Sign in again.");
  if (c.client_id !== d.clientId || c.redirect_uri !== d.redirectUri) throw new ErrorOAuth("invalid_grant", "The code was issued to another client.");
  const reto = createHash("sha256").update(d.verifier).digest("base64url");
  if (reto !== c.challenge) throw new ErrorOAuth("invalid_grant", "PKCE check failed.");
  const cliente = await leerCliente(c.client_id);
  return claveParaUsuario(c.user_id, cliente?.nombre ?? "AI assistant");
}

/** CORS for the endpoints assistants call from a browser (MCP Inspector, web clients). */
export const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type, mcp-protocol-version, mcp-session-id, last-event-id",
  "Access-Control-Expose-Headers": "WWW-Authenticate, mcp-session-id",
};

// One-off: sign in to Nova's MCP with OAuth and store the token in a Managed Agents vault,
// so the verification agent can use the MCP without our code in the middle.
// Anthropic refreshes the token on its own afterwards (refresh_token grant).
//
//   npm run nova-oauth
//
// Needs ANTHROPIC_API_KEY (.env.local or the environment). Reuses NOVA_VAULT_ID if set,
// otherwise creates a vault and prints its id. Never prints a token.
import Anthropic from "@anthropic-ai/sdk";
import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:http";

const MCP_URL = "https://staging-parallax.preview.novatalent.com/recruiter/mcp";
const ISSUER = "https://staging-parallax.preview.novatalent.com";
const PORT = 8765;
const REDIRECT = `http://127.0.0.1:${PORT}/callback`;

function cargarEnvLocal() {
  if (!existsSync(".env.local")) return;
  for (const linea of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(linea);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

const b64url = (b: Buffer) => b.toString("base64url");

function abrir(url: string) {
  const [cmd, args] =
    process.platform === "win32"
      ? ["rundll32", ["url.dll,FileProtocolHandler", url]]
      : process.platform === "darwin"
        ? ["open", [url]]
        : ["xdg-open", [url]];
  try {
    spawn(cmd, args, { stdio: "ignore", detached: true }).unref();
  } catch {
    /* the URL is printed anyway */
  }
}

async function json<T>(res: Response, que: string): Promise<T> {
  if (!res.ok) throw new Error(`${que}: HTTP ${res.status} ${await res.text()}`);
  return (await res.json()) as T;
}

interface Metadatos {
  authorization_endpoint: string;
  token_endpoint: string;
  registration_endpoint: string;
}
interface Registro {
  client_id: string;
  client_secret?: string;
  token_endpoint_auth_method?: string;
}
interface Tokens {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
}

function esperarCodigo(state: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const server = createServer((req, res) => {
      const url = new URL(req.url ?? "/", REDIRECT);
      if (url.pathname !== "/callback") {
        res.writeHead(404).end();
        return;
      }
      const code = url.searchParams.get("code");
      const error = url.searchParams.get("error");
      const ok = !!code && url.searchParams.get("state") === state;
      res.writeHead(ok ? 200 : 400, { "Content-Type": "text/html; charset=utf-8" });
      res.end(ok ? "<p>Listo. Puedes cerrar esta pestaña.</p>" : `<p>Error: ${error ?? "state no coincide"}</p>`);
      server.close();
      if (ok) resolve(code!);
      else reject(new Error(`OAuth: ${error ?? "state no coincide"}`));
    });
    server.listen(PORT, "127.0.0.1");
    setTimeout(() => {
      server.close();
      reject(new Error("Sin respuesta del navegador en 5 minutos"));
    }, 5 * 60_000).unref();
  });
}

async function main() {
  cargarEnvLocal();
  if (!process.env.ANTHROPIC_API_KEY) throw new Error("Falta ANTHROPIC_API_KEY (en .env.local o en el entorno)");

  const meta = await json<Metadatos>(await fetch(`${ISSUER}/.well-known/oauth-authorization-server`), "metadatos");

  // Dynamic client registration (public client, PKCE).
  const reg = await json<Registro>(
    await fetch(meta.registration_endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_name: "Verificador de CV (hackathon)",
        redirect_uris: [REDIRECT],
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
        token_endpoint_auth_method: "none",
      }),
    }),
    "registro del cliente",
  );

  const verifier = b64url(randomBytes(32));
  const challenge = b64url(createHash("sha256").update(verifier).digest());
  const state = b64url(randomBytes(16));
  const auth = new URL(meta.authorization_endpoint);
  auth.search = new URLSearchParams({
    response_type: "code",
    client_id: reg.client_id,
    redirect_uri: REDIRECT,
    code_challenge: challenge,
    code_challenge_method: "S256",
    state,
    resource: MCP_URL,
  }).toString();

  console.log("Inicia sesión en Nova en el navegador. Si no se abre solo, abre esta URL:\n");
  console.log(auth.toString() + "\n");
  const codigoP = esperarCodigo(state);
  abrir(auth.toString());
  const code = await codigoP;

  const cuerpo = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: REDIRECT,
    client_id: reg.client_id,
    code_verifier: verifier,
    resource: MCP_URL,
  });
  if (reg.client_secret) cuerpo.set("client_secret", reg.client_secret);
  const tokens = await json<Tokens>(
    await fetch(meta.token_endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: cuerpo,
    }),
    "canje del código",
  );

  // Check that the MCP accepts it before storing anything.
  const prueba = await fetch(MCP_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      Authorization: `Bearer ${tokens.access_token}`,
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "nova-oauth", version: "0.1" } },
    }),
  });
  if (!prueba.ok) throw new Error(`El MCP rechaza el token: HTTP ${prueba.status}`);
  console.log("El MCP de Nova acepta el token.");

  const client = new Anthropic();
  let vaultId = process.env.NOVA_VAULT_ID;
  if (!vaultId) {
    vaultId = (await client.beta.vaults.create({ display_name: "Nova (hackathon)" })).id;
    console.log("Vault creado.");
  }

  const tokenEndpointAuth = reg.client_secret
    ? reg.token_endpoint_auth_method === "client_secret_basic"
      ? { type: "client_secret_basic" as const, client_secret: reg.client_secret }
      : { type: "client_secret_post" as const, client_secret: reg.client_secret }
    : { type: "none" as const };

  await client.beta.vaults.credentials.create(vaultId, {
    display_name: "Nova Recruiter MCP",
    auth: {
      type: "mcp_oauth",
      mcp_server_url: MCP_URL,
      access_token: tokens.access_token,
      expires_at: tokens.expires_in ? new Date(Date.now() + tokens.expires_in * 1000).toISOString() : null,
      refresh: tokens.refresh_token
        ? {
            client_id: reg.client_id,
            refresh_token: tokens.refresh_token,
            token_endpoint: meta.token_endpoint,
            token_endpoint_auth: tokenEndpointAuth,
            resource: MCP_URL,
            scope: tokens.scope ?? null,
          }
        : null,
    },
  });

  console.log(`\nCredencial guardada en el vault ${vaultId}.`);
  if (!tokens.refresh_token) console.log("Aviso: Nova no dio refresh token; cuando caduque habrá que repetir esto.");
  if (!process.env.NOVA_VAULT_ID) console.log(`Añade NOVA_VAULT_ID=${vaultId} a .env.local y a las variables de Vercel.`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});

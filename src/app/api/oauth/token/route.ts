// POST /api/oauth/token — the assistant trades the one-time code (plus its PKCE verifier) for an access
// token. The token is a Fast check key named after the assistant, listed and revocable in "Connect AI".
import { canjearCodigo, CORS, ErrorOAuth } from "@/lib/oauth";

async function campos(request: Request): Promise<Record<string, string>> {
  const tipo = request.headers.get("content-type") ?? "";
  if (tipo.includes("application/json")) return (await request.json().catch(() => ({}))) as Record<string, string>;
  return Object.fromEntries(new URLSearchParams(await request.text()));
}

const fallo = (error: string, descripcion: string, status = 400) =>
  Response.json({ error, error_description: descripcion }, { status, headers: { ...CORS, "Cache-Control": "no-store" } });

export async function POST(request: Request) {
  const f = await campos(request);
  if (f.grant_type !== "authorization_code") return fallo("unsupported_grant_type", "Only authorization_code is supported.");
  if (!f.code || !f.client_id || !f.redirect_uri || !f.code_verifier) return fallo("invalid_request", "code, client_id, redirect_uri and code_verifier are required.");
  try {
    const token = await canjearCodigo({ codigo: f.code, clientId: f.client_id, redirectUri: f.redirect_uri, verifier: f.code_verifier });
    return Response.json({ access_token: token, token_type: "Bearer", scope: "fastcheck" }, { headers: { ...CORS, "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof ErrorOAuth) return fallo(e.codigo, e.message);
    return fallo("server_error", "Couldn't issue the token. Try again.", 500);
  }
}

export const OPTIONS = () => new Response(null, { status: 204, headers: CORS });

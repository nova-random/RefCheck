// /api/mcp — the Fast check MCP server (Streamable HTTP, stateless: one server per request).
// Authorization: Bearer fc_… — a personal key made in "Connect AI" (/connect). The request runs with
// a session of the key's owner, so RLS shows it only that person's company. See lib/mcp-server.ts.
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { conToken, hayCuentas } from "@/lib/auth";
import { sesionDeClave } from "@/lib/mcp-keys";
import { CORS } from "@/lib/oauth";
import { crearServidor } from "@/lib/mcp-server";

export const maxDuration = 120;

// A 401 points the client to the OAuth metadata (RFC 9728), so it can send the recruiter to sign in.
const rechazo = (request: Request, status: number, mensaje: string) =>
  Response.json(
    { jsonrpc: "2.0", error: { code: -32001, message: mensaje }, id: null },
    {
      status,
      headers: {
        ...CORS,
        ...(status === 401
          ? { "WWW-Authenticate": `Bearer realm="Fast check", resource_metadata="${new URL(request.url).origin}/.well-known/oauth-protected-resource"` }
          : {}),
      },
    },
  );

async function manejar(request: Request) {
  if (!hayCuentas) return rechazo(request, 503, "This Fast check has no accounts configured.");
  const clave = request.headers.get("authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (!clave) return rechazo(request, 401, "Sign in to Fast check to connect (OAuth), or send a key from Connect AI as 'Authorization: Bearer fc_…'.");
  let token: string | null;
  try {
    token = await sesionDeClave(clave);
  } catch {
    return rechazo(request, 502, "Couldn't open a session for this key. Try again in a moment.");
  }
  if (!token) return rechazo(request, 401, "That key isn't valid or was revoked. Create a new one in Fast check → Connect AI.");

  const origen = new URL(request.url).origin;
  return conToken(token, async () => {
    const server = crearServidor({ origen });
    const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    await server.connect(transport);
    const res = await transport.handleRequest(request);
    for (const [k, v] of Object.entries(CORS)) res.headers.set(k, v);
    return res;
  });
}

export const OPTIONS = () => new Response(null, { status: 204, headers: CORS });

export { manejar as GET, manejar as POST, manejar as DELETE };

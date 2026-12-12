// /api/mcp — the Fast check MCP server (Streamable HTTP, stateless: one server per request).
// Authorization: Bearer fc_… — a personal key made in "Connect Claude" (/connect). The request runs with
// a session of the key's owner, so RLS shows it only that person's company. See lib/mcp-server.ts.
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { conToken, hayCuentas } from "@/lib/auth";
import { sesionDeClave } from "@/lib/mcp-keys";
import { crearServidor } from "@/lib/mcp-server";

export const maxDuration = 120;

const rechazo = (status: number, mensaje: string) =>
  Response.json(
    { jsonrpc: "2.0", error: { code: -32001, message: mensaje }, id: null },
    { status, headers: status === 401 ? { "WWW-Authenticate": 'Bearer realm="Fast check"' } : undefined },
  );

async function manejar(request: Request) {
  if (!hayCuentas) return rechazo(503, "This Fast check has no accounts configured.");
  const clave = request.headers.get("authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (!clave) return rechazo(401, "Missing key. Create one in Fast check → Connect Claude and send it as 'Authorization: Bearer fc_…'.");
  let token: string | null;
  try {
    token = await sesionDeClave(clave);
  } catch {
    return rechazo(502, "Couldn't open a session for this key. Try again in a moment.");
  }
  if (!token) return rechazo(401, "That key isn't valid or was revoked. Create a new one in Fast check → Connect Claude.");

  const origen = new URL(request.url).origin;
  return conToken(token, async () => {
    const server = crearServidor({ origen });
    const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    await server.connect(transport);
    return transport.handleRequest(request);
  });
}

export { manejar as GET, manejar as POST, manejar as DELETE };

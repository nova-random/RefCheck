// /.well-known/mcp/server-card.json — lets an agent find the MCP server (/api/mcp) without anyone pasting its URL.
// /.well-known/mcp.json answers the same card.
import { DESCRIPCION, MCP } from "@/lib/agentes";
import { CORS } from "@/lib/oauth";

function tarjetaMcp(origen: string) {
  return {
    serverInfo: { name: MCP.nombre, title: MCP.titulo, version: MCP.version },
    description: DESCRIPCION,
    documentationUrl: `${origen}/docs`,
    transport: { type: "streamable-http", endpoint: `${origen}${MCP.ruta}` },
    capabilities: { tools: {}, resources: {} },
    authentication: {
      type: "oauth2",
      resource_metadata: `${origen}/.well-known/oauth-protected-resource`,
    },
  };
}

export function GET(request: Request) {
  return Response.json(tarjetaMcp(new URL(request.url).origin), { headers: CORS });
}

export const OPTIONS = () => new Response(null, { status: 204, headers: CORS });

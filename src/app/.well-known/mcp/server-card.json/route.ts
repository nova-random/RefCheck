// /.well-known/mcp/server-card.json — lets an agent find the MCP server (/api/mcp) without anyone pasting its URL.
// /.well-known/mcp.json answers the same card.
import { CORS } from "@/lib/oauth";

function tarjetaMcp(origen: string) {
  return {
    serverInfo: { name: "fast-check", title: "RefCheck", version: "1.0.0" },
    description:
      "Verifies candidates' CVs line by line against a professional network: which jobs the records confirm, which they contradict, and who could confirm the rest.",
    transport: { type: "streamable-http", endpoint: `${origen}/api/mcp` },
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

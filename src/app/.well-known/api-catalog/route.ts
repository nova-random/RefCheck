// /.well-known/api-catalog (RFC 9727) — points agents at RefCheck's API, its description and its docs.
import { MCP } from "@/lib/agentes";
import { CORS } from "@/lib/oauth";

export function GET(request: Request) {
  const o = new URL(request.url).origin;
  const catalogo = {
    linkset: [
      {
        anchor: `${o}${MCP.ruta}`,
        "service-desc": [{ href: `${o}/openapi.json`, type: "application/openapi+json" }],
        "service-doc": [{ href: `${o}/docs`, type: "text/html" }],
        "service-meta": [{ href: `${o}/.well-known/mcp/server-card.json`, type: "application/json" }],
      },
    ],
  };
  return new Response(JSON.stringify(catalogo), { headers: { ...CORS, "Content-Type": "application/linkset+json" } });
}

export const OPTIONS = () => new Response(null, { status: 204, headers: CORS });

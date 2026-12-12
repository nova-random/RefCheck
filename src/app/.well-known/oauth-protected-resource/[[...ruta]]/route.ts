// RFC 9728: tells an MCP client that /api/mcp signs in through this site's OAuth server.
// Also answers the path-suffixed form (/.well-known/oauth-protected-resource/api/mcp).
import { CORS, metadatosRecurso } from "@/lib/oauth";

export function GET(request: Request) {
  return Response.json(metadatosRecurso(new URL(request.url).origin), { headers: CORS });
}

export const OPTIONS = () => new Response(null, { status: 204, headers: CORS });

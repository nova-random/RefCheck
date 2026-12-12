// RFC 8414: where an MCP client registers, sends the recruiter to sign in, and gets its token.
import { CORS, metadatosServidor } from "@/lib/oauth";

export function GET(request: Request) {
  return Response.json(metadatosServidor(new URL(request.url).origin), { headers: CORS });
}

export const OPTIONS = () => new Response(null, { status: 204, headers: CORS });

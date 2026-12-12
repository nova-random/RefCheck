// POST /api/oauth/register — dynamic client registration (RFC 7591): an assistant introduces itself
// (its name and where to send the sign-in back) and gets a client_id. Public clients, PKCE required.
import { CORS, redireccionValida, registrarCliente } from "@/lib/oauth";

export async function POST(request: Request) {
  const d = (await request.json().catch(() => ({}))) as { client_name?: string; redirect_uris?: unknown };
  const uris = Array.isArray(d.redirect_uris) ? d.redirect_uris.filter((u): u is string => typeof u === "string") : [];
  if (!uris.length || !uris.every(redireccionValida))
    return Response.json({ error: "invalid_redirect_uri", error_description: "Give at least one https, localhost or app redirect URI." }, { status: 400, headers: CORS });
  const c = await registrarCliente(d.client_name ?? "AI assistant", uris);
  return Response.json(
    {
      client_id: c.id,
      client_name: c.nombre,
      redirect_uris: c.redirect_uris,
      grant_types: ["authorization_code"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
      client_id_issued_at: Math.floor(Date.now() / 1000),
    },
    { status: 201, headers: CORS },
  );
}

export const OPTIONS = () => new Response(null, { status: 204, headers: CORS });

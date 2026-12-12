// The sign-in page's API (needs the recruiter's session, like any page of the app).
// GET  ?client_id&redirect_uri — who is asking, if the request is valid.
// POST {client_id, redirect_uri, state, code_challenge, approve} — the URL to send the browser back to:
//      with a one-time code if they allowed it, with error=access_denied if not.
import { cabecerasBd, quienSoy, tokenActual, urlBd } from "@/lib/auth";
import { crearCodigo, leerCliente } from "@/lib/oauth";

async function validar(clientId: string | null, redirectUri: string | null) {
  const cliente = clientId ? await leerCliente(clientId) : null;
  if (!cliente) return { error: "This assistant isn't registered. Start the connection again from the assistant." };
  if (!redirectUri || !cliente.redirect_uris.includes(redirectUri)) return { error: "The address to return to doesn't match this assistant." };
  return { cliente };
}

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const v = await validar(q.get("client_id"), q.get("redirect_uri"));
  if ("error" in v) return Response.json({ error: v.error }, { status: 400 });
  const yo = await quienSoy();
  return Response.json({ nombre: v.cliente.nombre, empresa: yo?.empresa ?? null, persona: yo?.nombre ?? null });
}

export async function POST(request: Request) {
  const d = (await request.json().catch(() => ({}))) as {
    client_id?: string;
    redirect_uri?: string;
    state?: string;
    code_challenge?: string;
    code_challenge_method?: string;
    approve?: boolean;
  };
  const v = await validar(d.client_id ?? null, d.redirect_uri ?? null);
  if ("error" in v) return Response.json({ error: v.error }, { status: 400 });
  const vuelta = new URL(d.redirect_uri!);
  if (d.state) vuelta.searchParams.set("state", d.state);

  if (!d.approve) {
    vuelta.searchParams.set("error", "access_denied");
    return Response.json({ redirect: vuelta.toString() });
  }
  if (!d.code_challenge || (d.code_challenge_method ?? "S256") !== "S256")
    return Response.json({ error: "The assistant didn't send a PKCE challenge (S256)." }, { status: 400 });
  // Who is signed in, checked by Supabase (the cookie's JWT alone is not proof).
  const token = await tokenActual();
  const res = token ? await fetch(`${urlBd()}/auth/v1/user`, { headers: cabecerasBd(token), cache: "no-store" }) : null;
  const yo = res?.ok ? ((await res.json()) as { id: string }) : null;
  if (!yo?.id) return Response.json({ error: "Sign in to continue." }, { status: 401 });

  const codigo = await crearCodigo({ clientId: v.cliente.id, userId: yo.id, redirectUri: d.redirect_uri!, challenge: d.code_challenge });
  vuelta.searchParams.set("code", codigo);
  return Response.json({ redirect: vuelta.toString() });
}

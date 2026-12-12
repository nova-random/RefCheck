// GET    /api/connect          — the signed-in person's MCP keys (never the keys themselves).
// POST   /api/connect {nombre} — a new key; the only time it is returned in full.
// DELETE /api/connect?id=…     — revoke a key.
// Goes through the person's own session: RLS (migration 0005) limits each one to their own keys.
import { cabecerasBd, tokenActual, urlBd } from "@/lib/auth";
import { hashClave, nuevaClave, prefijoClave } from "@/lib/mcp-keys";

async function bd(ruta: string, init: RequestInit = {}) {
  const token = await tokenActual();
  if (!token) return null;
  return fetch(`${urlBd()}/rest/v1/${ruta}`, {
    ...init,
    headers: { ...cabecerasBd(token), "Content-Type": "application/json", Prefer: "return=representation" },
    cache: "no-store",
  });
}

const sinSesion = () => Response.json({ error: "Sign in to continue." }, { status: 401 });
const fallo = async (res: Response) => Response.json({ error: `Couldn't save it (${res.status}).` }, { status: 502 });

export async function GET() {
  const res = await bd("mcp_keys?select=id,nombre,prefijo,creada,usada&order=creada.desc");
  if (!res) return sinSesion();
  if (!res.ok) return fallo(res);
  return Response.json({ claves: await res.json() });
}

export async function POST(request: Request) {
  const { nombre } = (await request.json().catch(() => ({}))) as { nombre?: string };
  const clave = nuevaClave();
  const res = await bd("mcp_keys?select=id,nombre,prefijo,creada,usada", {
    method: "POST",
    body: JSON.stringify({ nombre: nombre?.trim().slice(0, 60) || "AI assistant", hash: hashClave(clave), prefijo: prefijoClave(clave) }),
  });
  if (!res) return sinSesion();
  if (!res.ok) return fallo(res);
  const [fila] = await res.json();
  return Response.json({ clave, fila });
}

export async function DELETE(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  if (!id || !/^[0-9a-f-]{36}$/.test(id)) return Response.json({ error: "Which key?" }, { status: 400 });
  const res = await bd(`mcp_keys?id=eq.${id}`, { method: "DELETE" });
  if (!res) return sinSesion();
  if (!res.ok) return fallo(res);
  return Response.json({ ok: true });
}

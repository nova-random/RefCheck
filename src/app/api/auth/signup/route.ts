// POST /api/auth/signup — JSON { nombre, empresa, email, password }: creates the account and its
// company (the new user is its first member), then signs in.
import { ErrorAuth, hayCuentas, registrar } from "@/lib/auth";
import { respuestaError } from "@/lib/server";
import { guardarSesion } from "@/lib/session";

export async function POST(request: Request) {
  try {
    if (!hayCuentas) throw new ErrorAuth("Accounts aren't set up on this server.", 503);
    const d = (await request.json()) as { nombre?: string; empresa?: string; email?: string; password?: string };
    const nombre = d.nombre?.trim() ?? "";
    const empresa = d.empresa?.trim() ?? "";
    const email = d.email?.trim().toLowerCase() ?? "";
    if (!nombre || !empresa) throw new ErrorAuth("Enter your name and your company.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ErrorAuth("Enter your work email, for example name@company.com.");
    const inicio = await guardarSesion(await registrar({ nombre, empresa, email, clave: d.password ?? "" }));
    return Response.json({ ok: true, inicio });
  } catch (e) {
    return respuestaError(e);
  }
}

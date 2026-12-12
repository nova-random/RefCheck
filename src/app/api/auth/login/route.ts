// POST /api/auth/login, JSON { email, password }: signs in, sets the session cookies and answers with
// `inicio`, the start page of the account's role.
import { entrar, ErrorAuth, hayCuentas } from "@/lib/auth";
import { respuestaError } from "@/lib/server";
import { guardarSesion } from "@/lib/session";

export async function POST(request: Request) {
  try {
    if (!hayCuentas) throw new ErrorAuth("Accounts aren't set up on this server.", 503);
    const { email, password } = (await request.json()) as { email?: string; password?: string };
    if (!email?.trim() || !password) throw new ErrorAuth("Enter your email and password.");
    const inicio = await guardarSesion(await entrar(email.trim().toLowerCase(), password));
    return Response.json({ ok: true, inicio });
  } catch (e) {
    return respuestaError(e);
  }
}

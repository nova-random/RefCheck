// Setting and clearing the session cookies from route handlers.
import { cookies } from "next/headers";
import { COOKIE_ACCESO, COOKIE_REFRESCO, cookiesDeSesion, INICIO, rolDe, type Tokens } from "./auth";

/** Sets the session cookies and returns the start page of the account's role. */
export async function guardarSesion(t: Tokens): Promise<string> {
  const jar = await cookies();
  for (const c of cookiesDeSesion(t)) jar.set(c);
  return INICIO[rolDe(t.access_token)];
}

export async function cerrarSesion() {
  const jar = await cookies();
  jar.delete(COOKIE_ACCESO);
  jar.delete(COOKIE_REFRESCO);
}

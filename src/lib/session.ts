// Setting and clearing the session cookies from route handlers.
import { cookies } from "next/headers";
import { COOKIE_ACCESO, COOKIE_REFRESCO, cookiesDeSesion, type Tokens } from "./auth";

export async function guardarSesion(t: Tokens) {
  const jar = await cookies();
  for (const c of cookiesDeSesion(t)) jar.set(c);
}

export async function cerrarSesion() {
  const jar = await cookies();
  jar.delete(COOKIE_ACCESO);
  jar.delete(COOKIE_REFRESCO);
}

// Setting and clearing the session cookies from route handlers.
import { cookies } from "next/headers";
import { COOKIE_ACCESO, COOKIE_REFRESCO, COOKIE_ROL, cookiesDeSesion, type Rol, type Tokens } from "./auth";

/** `rolDemo` is only for the demo entries, which share one account; a real account carries its own role. */
export async function guardarSesion(t: Tokens, rolDemo?: Rol) {
  const jar = await cookies();
  for (const c of cookiesDeSesion(t)) jar.set(c);
  if (rolDemo) jar.set({ name: COOKIE_ROL, value: rolDemo, httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 30 });
  else jar.delete(COOKIE_ROL);
}

export async function cerrarSesion() {
  const jar = await cookies();
  jar.delete(COOKIE_ACCESO);
  jar.delete(COOKIE_REFRESCO);
  jar.delete(COOKIE_ROL);
}

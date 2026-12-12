// POST /api/auth/logout — clears the session cookies.
import { cerrarSesion } from "@/lib/session";

export async function POST() {
  await cerrarSesion();
  return Response.json({ ok: true });
}

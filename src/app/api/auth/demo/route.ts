// POST /api/auth/demo — signs in as the demo recruiter (Pablo R. at Derporis). The first time, it
// creates that account and its company and loads the sample positions into it. Needs DEMO_PASSWORD.
import { conToken, DEMO, entrar, ErrorAuth, esRol, hayCuentas, registrar } from "@/lib/auth";
import { restablecerEmpresa } from "@/lib/company";
import { respuestaError } from "@/lib/server";
import { guardarSesion } from "@/lib/session";
import { listar, restablecer } from "@/lib/store";

export async function POST(request: Request) {
  try {
    // Which part of the app to enter: recruiter (default), empresa (validations) or candidato (their own area).
    const { rol } = (await request.json().catch(() => ({}))) as { rol?: unknown };
    if (!hayCuentas || !DEMO.clave) throw new ErrorAuth("The demo account isn't set up on this server.", 503);
    let tokens;
    try {
      tokens = await entrar(DEMO.email, DEMO.clave);
    } catch (e) {
      if (!(e instanceof ErrorAuth) || e.status !== 401) throw e;
      tokens = await registrar({ nombre: DEMO.nombre, empresa: DEMO.empresa, email: DEMO.email, clave: DEMO.clave });
    }
    // A demo company with nothing in it gets the sample positions.
    await conToken(tokens.access_token, async () => {
      if (!(await listar()).length) await Promise.all([restablecer(), restablecerEmpresa()]);
    });
    await guardarSesion(tokens, esRol(rol) ? rol : "recruiter");
    return Response.json({ ok: true });
  } catch (e) {
    return respuestaError(e);
  }
}

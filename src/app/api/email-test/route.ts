// Email test (page /email-test): sends one real referee invitation, with its answer link, to any address typed
// in, so the whole loop can be tried from a real inbox. It skips CORREO_REDIRIGIR and CORREO_PERMITIDOS on purpose
// (the address is chosen by hand) but still needs Resend: RESEND_API_KEY and CORREO_REMITENTE.
// GET: checked candidates of every job, with their invitations. POST { posicion, candidato, contacto?, para }: sends
// that invitation (or, when the candidate has none yet, picks the referees and sends the first one) to `para`.
import { empresa } from "@/lib/company";
import { configCorreo, cuerpoConEnlace, enviarResend } from "@/lib/correo";
import { htmlInvitacion } from "@/lib/correo-html";
import type { CandidatoPos } from "@/lib/positions";
import { aprobarReferentes, preguntarReferentes } from "@/lib/referentes-servidor";
import { ErrorUsuario, respuestaError } from "@/lib/server";
import { listar, modificar, obtener } from "@/lib/store";
import { baseUrl, fusionarRespuestas, ponerEnlaces } from "@/lib/testigo";

export interface InvitacionPrueba {
  id: string;
  referente: string;
  empresa: string;
  respondida: boolean;
  enviadaA: string | null;
}

export interface CandidatoPrueba {
  posicion: string;
  puesto: string;
  id: string;
  nombre: string;
  invitaciones: InvitacionPrueba[];
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const enviadas = (c: CandidatoPos) => (c.referentes ?? []).filter((ct) => ct.estado !== "borrador");

export async function GET() {
  try {
    const cfg = configCorreo();
    const candidatos: CandidatoPrueba[] = (await listar()).flatMap((p) =>
      p.candidatos
        .filter((c) => c.estado === "listo" && c.claims)
        .map((c) => ({
          posicion: p.id,
          puesto: p.titulo,
          id: c.id,
          nombre: c.claims?.nombre || c.nombre,
          invitaciones: enviadas(c).map((ct) => ({
            id: ct.id,
            referente: ct.referente.nombre,
            empresa: ct.empresa,
            respondida: ct.estado === "respondido",
            enviadaA: ct.envio?.estado === "enviado" ? (ct.envio.a ?? null) : null,
          })),
        })),
    );
    return Response.json({ candidatos, listo: Boolean(cfg.clave && cfg.remitente) });
  } catch (e) {
    return respuestaError(e);
  }
}

interface Cuerpo {
  posicion?: string;
  candidato?: string;
  contacto?: string | null;
  para?: string;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as Cuerpo;
    const para = body.para?.trim() ?? "";
    if (!EMAIL.test(para)) throw new ErrorUsuario("Type a valid email address.");
    const cfg = configCorreo();
    if (!cfg.clave || !cfg.remitente) throw new ErrorUsuario("Email isn't set up on this server: it needs RESEND_API_KEY and CORREO_REMITENTE.", 503);

    const pos = body.posicion ? await obtener(body.posicion) : null;
    if (!pos) throw new ErrorUsuario("That job doesn't exist.", 404);
    let c = pos.candidatos.find((x) => x.id === body.candidato);
    if (!c) throw new ErrorUsuario("That candidate doesn't exist.", 404);

    // No invitations yet: pick the referees as "Ask referees" does. Only the chosen one is sent; the rest stay in
    // the outbox, so nothing else goes out later on its own.
    const nuevas = !enviadas(c).length;
    if (nuevas) {
      c = aprobarReferentes(await preguntarReferentes(c, pos, (await empresa()).nombre));
      if (!enviadas(c).length) throw new ErrorUsuario("Nothing to ask about this candidate: the data already settles every open claim.", 409);
    }
    c = ponerEnlaces(c, pos.id, baseUrl(new URL(request.url).origin));

    const abiertas = enviadas(c).filter((ct) => ct.estado !== "respondido");
    const ct = body.contacto ? abiertas.find((x) => x.id === body.contacto) : abiertas[0];
    if (!ct) throw new ErrorUsuario(body.contacto ? "That referee already answered, or the invitation no longer exists." : "Every referee of this candidate already answered.", 409);
    if (!ct.enlace) throw new ErrorUsuario("Couldn't make the answer link for this invitation.", 500);

    const en = new Date().toISOString();
    let error: string | null = null;
    let id_proveedor: string | null = null;
    try {
      ({ id: id_proveedor } = await enviarResend(
        { to: para, subject: ct.asunto, text: cuerpoConEnlace(ct), html: htmlInvitacion(ct) },
        { clave: cfg.clave, remitente: cfg.remitente, idempotencia: `prueba-${c.id}-${ct.id}-${Date.now()}` },
      ));
    } catch (e) {
      error = (e as Error).message;
    }

    const fuera = "Email test: only the chosen invitation was sent.";
    const referentes = (c.referentes ?? []).map((x) =>
      x.id === ct.id
        ? { ...x, envio: error ? { estado: "fallido" as const, a: para, en, error } : { estado: "enviado" as const, a: para, en, id_proveedor: id_proveedor! } }
        : nuevas && x.estado !== "borrador" && !x.envio
          ? { ...x, envio: { estado: "en_bandeja" as const, en, error: fuera } }
          : x,
    );
    await modificar((ps) => {
      const guardado = ps.find((p) => p.id === pos.id)?.candidatos.find((x) => x.id === c!.id);
      // Keep any answer a referee gave through their link meanwhile.
      if (guardado) guardado.referentes = fusionarRespuestas({ ...c!, referentes }, guardado).referentes;
    });

    if (error) throw new ErrorUsuario(`Resend didn't send it: ${error}`, 502);
    return Response.json({ para, referente: ct.referente.nombre, empresa: ct.empresa, asunto: ct.asunto, enlace: ct.enlace });
  } catch (e) {
    return respuestaError(e);
  }
}

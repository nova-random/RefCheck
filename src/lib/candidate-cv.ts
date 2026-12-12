// A candidate's own checked CV (/me/verify → /me) and their applications.
// - The CV and its check live in `candidate_cvs` (supabase/migrations/0007), one row per candidate account,
//   read and written with the candidate's own token: RLS lets them reach only their row.
// - The job board lists every open position on the platform, and applying copies the CV into that position
//   for the recruiter. Both cross companies, so they run on the server with the service role key, and only
//   do exactly that: list titles and requirements, and add this one candidate.
// The work-life report itself is never stored: only how each CV line compared with it.
import { cabecerasBd, ErrorAuth, hayCuentas, leerToken, rolDe, tokenActual, urlBd } from "./auth";
import { ofertasPara, type AreaCandidato, type LineaCv, type PuestoAbierto } from "./candidate-area";
import { verificar } from "./checks";
import type { RevisionCv } from "./cv-review";
import { normalizar } from "./data";
import type { CandidatoPos, Posicion } from "./positions";
import { ErrorUsuario } from "./server";
import type { CvClaims } from "./types";

export interface CvGuardado {
  nombre: string;
  claims: CvClaims;
  revision: RevisionCv;
  vida_laboral: boolean;
  aplicadas: string[];
  actualizado: string;
}

const SECRETA = process.env.SUPABASE_SERVICE_ROLE_KEY;

async function rest<T>(ruta: string, init: RequestInit & { prefer?: string; servicio?: boolean } = {}): Promise<T> {
  const { prefer, servicio, ...resto } = init;
  let cabeceras: Record<string, string>;
  if (servicio) cabeceras = { apikey: SECRETA!, Authorization: `Bearer ${SECRETA}` };
  else {
    const token = await tokenActual();
    if (!token) throw new ErrorAuth("Sign in to continue.", 401);
    cabeceras = cabecerasBd(token);
  }
  const res = await fetch(`${urlBd()}/rest/v1/${ruta}`, {
    ...resto,
    headers: { ...cabeceras, "Content-Type": "application/json", ...(prefer ? { Prefer: prefer } : {}) },
    cache: "no-store",
  });
  if (res.status === 401) throw new ErrorAuth("Your session ended. Sign in again.", 401);
  if (!res.ok) throw new Error(`Supabase ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const texto = await res.text();
  return (texto ? JSON.parse(texto) : null) as T;
}

async function yo(): Promise<string> {
  const t = leerToken((await tokenActual()) ?? undefined);
  if (!t) throw new ErrorAuth("Sign in to continue.", 401);
  return t.sub;
}

/** Whether a candidate account is signed in to save to (no accounts: local work, nothing is saved). */
export async function puedoGuardar(): Promise<boolean> {
  const token = await tokenActual();
  return hayCuentas && Boolean(token) && rolDe(token ?? undefined) === "candidato";
}

/** Saves (or replaces) the candidate's checked CV. The jobs they already applied to are kept. */
export async function guardarMiCv(claims: CvClaims, revision: RevisionCv): Promise<void> {
  await rest("candidate_cvs?on_conflict=user_id", {
    method: "POST",
    body: JSON.stringify({
      user_id: await yo(),
      nombre: claims.nombre || "My CV",
      claims,
      revision,
      vida_laboral: revision.vidaLaboral === "cruzada",
      actualizado: new Date().toISOString(),
    }),
    prefer: "resolution=merge-duplicates,return=minimal",
  });
}

export async function leerMiCv(): Promise<CvGuardado | null> {
  if (!hayCuentas) return null;
  const filas = await rest<CvGuardado[]>("candidate_cvs?select=nombre,claims,revision,vida_laboral,aplicadas,actualizado");
  return filas[0] ?? null;
}

// ---------- the job board ----------
interface FilaPuesto {
  company_id: string;
  id: string;
  titulo: string;
  departamento: string | null;
  ubicacion: string | null;
  creada: string | null;
  datos: Omit<Posicion, "candidatos">;
  companies: { nombre: string } | null;
}

/** Every open position on the platform, as the board shows it. Its id is "company_id:position_id". */
export async function puestosAbiertos(): Promise<PuestoAbierto[]> {
  if (!SECRETA) return [];
  const filas = await rest<FilaPuesto[]>("positions?select=company_id,id,titulo,departamento,ubicacion,creada,datos,companies(nombre)&order=orden", { servicio: true });
  const hoy = Date.now();
  return filas.map((f) => ({
    id: `${f.company_id}:${f.id}`,
    titulo: f.titulo,
    empresa: f.companies?.nombre ?? "",
    lugar: f.ubicacion ?? "",
    departamento: f.departamento ?? "",
    hace: Math.max(1, Math.round((hoy - Date.parse(f.creada ?? f.datos.creada ?? "")) / 86_400_000) || 1),
    descripcion: f.datos.descripcion ?? "",
    requisitos: f.datos.requisitos ?? [],
  }));
}

/** The /me area from a saved CV: its lines in the candidate's own wording, the colleagues, the real job board. */
export async function areaDesdeCv(cv: CvGuardado): Promise<AreaCandidato> {
  const r = cv.revision;
  const lineas: LineaCv[] = r.lineas.map((l) => ({
    id: l.id,
    tipo: l.tipo,
    titulo: l.titulo,
    detalle: l.detalle,
    estado: l.estado,
    nota: l.nota,
    sugerencia: l.sugerencia,
    empresa: l.tipo === "experiencia" ? (cv.claims.experiencias[Number(l.id.split("-")[1])]?.empresa ?? null) : null,
  }));
  const texto = (l: LineaCv) => normalizar(`${l.titulo} ${cv.claims.experiencias[Number(l.id.split("-")[1])]?.descripcion ?? ""}`);
  return {
    nombre: r.nombre || cv.nombre,
    titular: r.titular ?? "",
    ciudad: r.ciudad ?? "",
    lineas,
    contactos: r.colegas.map((c, i) => ({ id: `col-${i}`, nombre: c.nombre, motivo: c.motivo, relacion: null, linea: c.linea, estado: "sugerido" })),
    ofertas: ofertasPara(lineas, texto, await puestosAbiertos()),
    propio: true,
    aplicadas: cv.aplicadas,
  };
}

/**
 * Applies with the saved CV: the candidate is added to that position (checked like any other CV the
 * recruiter uploads, plus how it compared with the work-life report) and the offer is marked as applied.
 */
export async function postular(ofertaId: string): Promise<{ titulo: string; empresa: string }> {
  const cv = await leerMiCv();
  if (!cv) throw new ErrorUsuario("Check your CV first, then apply with it.");
  // Applying twice changes nothing: the recruiter may already be working on this applicant.
  if (cv.aplicadas.includes(ofertaId)) throw new ErrorUsuario("You've already applied to this job.", 409);
  const [companyId, positionId] = ofertaId.split(":");
  if (!companyId || !positionId || !SECRETA) throw new ErrorUsuario("That job isn't open anymore.", 404);
  const enc = encodeURIComponent;
  const [puesto] = await rest<{ titulo: string; companies: { nombre: string } | null }[]>(
    `positions?select=titulo,companies(nombre)&company_id=eq.${enc(companyId)}&id=eq.${enc(positionId)}`,
    { servicio: true },
  );
  if (!puesto) throw new ErrorUsuario("That job isn't open anymore.", 404);

  const uid = await yo();
  const ahora = new Date().toISOString();
  const r = cv.revision;
  const c: CandidatoPos = {
    id: `self-${uid.slice(0, 8)}`,
    nombre: cv.claims.nombre || cv.nombre,
    titular: cv.claims.titular,
    ciudad: cv.claims.ciudad,
    personaId: null,
    fuente: "texto",
    fichero: null,
    estado: "listo",
    error: null,
    claims: cv.claims,
    resultado: verificar(cv.claims, null),
    texto: null,
    mentiras: null,
    autorizacion: "no",
    creado: ahora,
    comprobado: ahora,
    autocomprobado: {
      vidaLaboral: cv.vida_laboral,
      lineas: r.lineas
        .filter((l) => l.tipo === "experiencia")
        .map((l) => ({ titulo: l.titulo, empresa: l.detalle.split(" · ")[0], cv: l.detalle.split(" · ")[1] ?? "", registro: l.registro, estado: l.estado })),
      en: cv.actualizado,
    },
  };
  // First in the list: one place above the current first.
  const [primero] = await rest<{ orden: number }[]>(
    `candidates?select=orden&company_id=eq.${enc(companyId)}&position_id=eq.${enc(positionId)}&order=orden.asc&limit=1`,
    { servicio: true },
  );
  await rest("candidates?on_conflict=company_id,position_id,id", {
    servicio: true,
    method: "POST",
    body: JSON.stringify({
      company_id: companyId,
      position_id: positionId,
      id: c.id,
      orden: (primero?.orden ?? 0) - 1,
      nombre: c.nombre,
      estado: c.estado,
      fuente: c.fuente,
      veredicto: c.resultado?.veredicto ?? null,
      creado: ahora,
      comprobado: ahora,
      datos: c,
      actualizado: ahora,
    }),
    prefer: "resolution=merge-duplicates,return=minimal",
  });
  await rest(`candidate_cvs?user_id=eq.${uid}`, { method: "PATCH", body: JSON.stringify({ aplicadas: [...cv.aplicadas, ofertaId] }), prefer: "return=minimal" });
  return { titulo: puesto.titulo, empresa: puesto.companies?.nombre ?? "" };
}

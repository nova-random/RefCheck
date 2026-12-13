// ATS connectors for applicants. Each one calls the real API when its key is in .env.local, and
// otherwise simulates a response with the same shape, filled with people from the network.
import { construirCv } from "../demo";
import { nuevoId, type CandidatoPos, type Posicion } from "../positions";
import { comprobar, ErrorUsuario } from "../server";
import type { Empresa } from "../company";
import { PLATAFORMAS, PLATAFORMAS_EXTRA } from "../job-boards";
import { CONECTORES } from "./connectors";
import { aspirantes } from "./simulation";
import type { Conector, Inscrito, Peticion } from "./types";

export type { Conector, Inscrito } from "./types";

export function conector(id: string): Conector {
  const c = CONECTORES.find((x) => x.id === id);
  if (!c) throw new ErrorUsuario("We don't know that platform.");
  return c;
}

/** The connector's env vars, or null when it has none set (or needs a partner agreement we don't have). */
function entorno(c: Conector): Record<string, string> | null {
  if (!c.variables.length) return null;
  const env: Record<string, string> = {};
  for (const v of c.variables) {
    const x = process.env[v]?.trim();
    if (!x) return null;
    env[v] = x;
  }
  return env;
}

export interface Bandeja {
  plataforma: { id: string; nombre: string; acceso: Conector["acceso"]; docs: string; comoConectar: string; variables: string[] };
  modo: "real" | "simulado";
  peticion: Peticion;
  /** The raw response, real or simulated, as the ATS returns it. */
  bruto: unknown;
  inscritos: Inscrito[];
}

const IMPORTABLES = [...PLATAFORMAS, ...PLATAFORMAS_EXTRA];

/** The platforms this company uses for this position: its own, the ones the posting came from, and any with a key. */
export function usadas(pos: Posicion, emp: Empresa): Set<string> {
  return new Set([
    ...emp.plataformas,
    pos.fuente,
    ...(pos.publicadaEn ?? []).map((p) => p.plataforma),
    ...CONECTORES.filter((c) => entorno(c) !== null).map((c) => c.id),
  ]);
}

/** How a platform the company doesn't use gets turned on, in the user's words. */
export function comoActivar(c: Conector): string {
  if ((IMPORTABLES as readonly string[]).includes(c.id)) return `Turns on when you import postings from ${c.nombre}.`;
  if (c.acceso === "clave") return `Turns on when you add your ${c.nombre} API key.`;
  return `Needs a partner agreement with ${c.nombre}.`;
}

export function listaConectores(pos: Posicion, emp: Empresa) {
  const u = usadas(pos, emp);
  return CONECTORES.map((c) => ({
    id: c.id,
    nombre: c.nombre,
    acceso: c.acceso,
    docs: c.docs,
    comoConectar: c.comoConectar,
    variables: c.variables,
    conectado: entorno(c) !== null,
    usada: u.has(c.id),
    comoActivar: comoActivar(c),
  }));
}

export async function bandeja(pos: Posicion, id: string): Promise<Bandeja> {
  const c = conector(id);
  const env = entorno(c);
  const plataforma = { id: c.id, nombre: c.nombre, acceso: c.acceso, docs: c.docs, comoConectar: c.comoConectar, variables: c.variables };
  const peticion = c.peticion(pos);
  const yaEstan = new Set(pos.candidatos.map((x) => x.origen && `${x.origen.plataforma}:${x.origen.externalId}`).filter(Boolean));
  const fuera = (i: Inscrito) => !yaEstan.has(`${c.id}:${i.externalId}`);

  if (env && c.real) {
    const bruto = await c.real(pos, env);
    return { plataforma, modo: "real", peticion, bruto, inscritos: c.normalizar(bruto).filter(fuera) };
  }
  // The same inbox every time: people already brought from this ATS stay in it (and are filtered out below).
  const asp = aspirantes({ ...pos, candidatos: pos.candidatos.filter((x) => x.origen?.plataforma !== c.id) }, c.id);
  const bruto = c.simular(pos, asp);
  const porId = new Map(asp.map((a) => [c.idSimulado(a), a]));
  const inscritos = c.normalizar(bruto).map((i) => {
    const a = porId.get(i.externalId);
    // Only where the real API would hand over a CV (Personio's, for one, cannot).
    return a && i.cv ? { ...i, cv: { personaId: a.persona.id, mentiras: a.cv.mentiras.length > 0 } } : i;
  });
  return { plataforma, modo: "simulado", peticion, bruto, inscritos: inscritos.filter(fuera) };
}

/** Builds the candidate for one applicant and checks their CV. */
/** The applicant as a candidate, saved before their CV is read (`leerDeAts`). */
export function nuevoDeAts(i: Inscrito, plataforma: Conector, simulado: boolean): CandidatoPos {
  return {
    id: nuevoId(),
    nombre: i.nombre,
    titular: i.titular,
    ciudad: i.ciudad,
    personaId: null,
    fuente: "ats",
    fichero: null,
    origen: { plataforma: plataforma.id, externalId: i.externalId, simulado },
    estado: "comprobando",
    error: null,
    claims: null,
    resultado: null,
    texto: null,
    mentiras: null,
    autorizacion: "no",
    creado: new Date().toISOString(),
    // Known before reading for a network example, so the same person isn't brought in twice.
    ...(i.cv && "personaId" in i.cv ? { personaId: i.cv.personaId } : {}),
  };
}

/** Fetches and reads the applicant's CV into `c`; a CV that can't be had or read leaves `c` with the error. */
export async function leerDeAts(c: CandidatoPos, i: Inscrito, plataforma: Conector): Promise<void> {
  const env = entorno(plataforma);
  try {
    if (i.cv && "personaId" in i.cv) {
      const demo = construirCv(i.cv.personaId, i.cv.mentiras);
      if (!demo) throw new ErrorUsuario("We couldn't find this applicant's CV.");
      c.personaId = i.cv.personaId;
      c.claims = demo.claims;
      c.mentiras = demo.mentiras.length ? demo.mentiras : null;
      c.fichero = `CV from ${plataforma.nombre}`;
      await comprobar(c);
    } else if (i.cv && "base64" in i.cv) {
      c.fichero = i.cv.nombre ?? `CV from ${plataforma.nombre}`;
      await comprobar(c, { pdfBase64: i.cv.base64 });
    } else if (i.cv) {
      const cabeceras = env && plataforma.cabecerasCv ? plataforma.cabecerasCv(env) : undefined;
      const r = await fetch(i.cv.url, { headers: cabeceras, signal: AbortSignal.timeout(20_000) });
      if (!r.ok) throw new ErrorUsuario(`${plataforma.nombre} didn't give us the CV (error ${r.status}).`);
      const tipo = r.headers.get("content-type") ?? "";
      const datos = Buffer.from(await r.arrayBuffer());
      c.fichero = i.cv.nombre ?? `CV from ${plataforma.nombre}`;
      if (tipo.includes("pdf") || datos.subarray(0, 4).toString() === "%PDF") await comprobar(c, { pdfBase64: datos.toString("base64") });
      else if (tipo.startsWith("text/")) await comprobar(c, { texto: datos.toString("utf8") });
      else throw new ErrorUsuario("The CV isn't a PDF. Download it and paste its text.");
    } else {
      c.estado = "error";
      c.error = `${plataforma.nombre} doesn't share the CV through its API. Download it from ${plataforma.nombre} and paste its text.`;
    }
  } catch (e) {
    c.estado = "error";
    c.error = e instanceof Error ? e.message : "Couldn't check this CV.";
  }
}

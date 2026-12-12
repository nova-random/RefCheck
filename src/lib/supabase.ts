// Supabase as the app's database (tables in supabase/migrations/0001_fast_check.sql), through its REST
// API with the secret key (sb_secret_… or the legacy service_role JWT): server-side only, never sent
// to the browser. Used by kv.ts when SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set.
import type { Empresa } from "./company";
import type { CandidatoPos, Posicion } from "./positions";

const URL_SB = process.env.SUPABASE_URL?.replace(/\/$/, "");
const KEY_SB = process.env.SUPABASE_SERVICE_ROLE_KEY;

export const haySupabase = Boolean(URL_SB && KEY_SB);

async function rest<T>(
  ruta: string,
  init: RequestInit & { prefer?: string } = {},
): Promise<T> {
  const { prefer, ...resto } = init;
  const res = await fetch(`${URL_SB}/rest/v1/${ruta}`, {
    ...resto,
    headers: {
      apikey: KEY_SB!,
      // Legacy service_role keys are JWTs and go as Bearer too; new sb_secret_ keys go in apikey only.
      ...(KEY_SB!.startsWith("eyJ") ? { Authorization: `Bearer ${KEY_SB}` } : {}),
      "Content-Type": "application/json",
      ...(prefer ? { Prefer: prefer } : {}),
    },
    cache: "no-store",
  });
  if (!res.ok)
    throw new Error(
      `Supabase ${res.status}: ${(await res.text()).slice(0, 300)}`,
    );
  const texto = await res.text();
  return (texto ? JSON.parse(texto) : null) as T;
}

/** A PostgREST `in` list, quoting each id. */
const lista = (ids: string[]) =>
  `(${ids.map((id) => `"${id.replace(/["\\]/g, "\\$&")}"`).join(",")})`;
const fechaO = (s: string | null | undefined) =>
  s && !Number.isNaN(Date.parse(s)) ? s : null;

interface FilaPosicion {
  datos: Omit<Posicion, "candidatos">;
  candidates: { datos: CandidatoPos }[];
}

/**
 * Every position with its candidates, in the app's order. An empty database stays empty (no example
 * positions are added on their own); POST /api/reset loads them on purpose.
 */
export async function leerPosiciones(): Promise<Posicion[]> {
  const filas = await rest<FilaPosicion[]>(
    "positions?select=datos,candidates(datos)&order=orden&candidates.order=orden",
  );
  return filas.map((f) => ({
    ...f.datos,
    candidatos: f.candidates.map((c) => c.datos),
  }));
}

/** Makes the tables hold exactly these positions and candidates. */
export async function guardarPosiciones(ps: Posicion[]): Promise<void> {
  const ahora = new Date().toISOString();
  const posiciones = ps.map((pos, orden) => {
    const p: Partial<Posicion> = { ...pos };
    delete p.candidatos;
    return {
      id: pos.id,
      orden,
      titulo: pos.titulo,
      departamento: pos.departamento,
      ubicacion: pos.ubicacion,
      fuente: pos.fuente,
      requisitos_estado: pos.requisitosEstado,
      creada: fechaO(pos.creada),
      datos: p,
      actualizado: ahora,
    };
  });
  const candidatos = ps.flatMap((p) =>
    p.candidatos.map((c, orden) => ({
      position_id: p.id,
      id: c.id,
      orden,
      nombre: c.nombre,
      estado: c.estado,
      fuente: c.fuente,
      veredicto: c.resultado?.veredicto ?? null,
      creado: fechaO(c.creado),
      comprobado: fechaO(c.comprobado),
      datos: c,
      actualizado: ahora,
    })),
  );

  // Gone positions first (their candidates go with them), then upserts, then gone candidates.
  await rest(
    ps.length
      ? `positions?id=not.in.${lista(ps.map((p) => p.id))}`
      : "positions?id=not.is.null",
    {
      method: "DELETE",
    },
  );
  if (posiciones.length)
    await rest("positions?on_conflict=id", {
      method: "POST",
      body: JSON.stringify(posiciones),
      prefer: "resolution=merge-duplicates,return=minimal",
    });
  if (candidatos.length)
    await rest("candidates?on_conflict=position_id,id", {
      method: "POST",
      body: JSON.stringify(candidatos),
      prefer: "resolution=merge-duplicates,return=minimal",
    });
  for (const p of ps)
    await rest(
      p.candidatos.length
        ? `candidates?position_id=eq.${encodeURIComponent(p.id)}&id=not.in.${lista(p.candidatos.map((c) => c.id))}`
        : `candidates?position_id=eq.${encodeURIComponent(p.id)}`,
      { method: "DELETE" },
    );
}

export async function leerEmpresa(): Promise<Empresa | null> {
  const filas = await rest<{ nombre: string; plataformas: string[] }[]>(
    "company?select=nombre,plataformas&id=eq.1",
  );
  return filas[0] ?? null;
}

export async function guardarEmpresa(e: Empresa): Promise<void> {
  await rest("company?on_conflict=id", {
    method: "POST",
    body: JSON.stringify([
      {
        id: 1,
        nombre: e.nombre,
        plataformas: e.plataformas,
        actualizado: new Date().toISOString(),
      },
    ]),
    prefer: "resolution=merge-duplicates,return=minimal",
  });
}

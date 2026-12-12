// Simulated applicants for the ATS connectors that need a customer key or a partner agreement.
// They are people from Nova's synthetic network whose career fits the position, so the check gives
// real results; some get lies injected, like a real pipeline would have. Deterministic per position.
import { construirCv, type DemoCv } from "../demo";
import { historialPorPersona, normalizar, personas, type Persona } from "../data";
import type { Posicion } from "../positions";

export interface Aspirante {
  persona: Persona;
  cv: DemoCv;
  /** Stable ids so the same applicant keeps the same id between calls. */
  semilla: number;
  aplicado: Date;
  fase: "nuevo" | "cribado" | "entrevista";
  email: string;
  telefono: string;
}

function hash(s: string): number {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return h;
}

const VACIAS = new Set("de del la las el los en y o a para con un una senior junior staff lead mid".split(" "));
// Compared by stem (first 7 letters), so "desarrolladora" matches "desarrollador/a" and "product" matches "producto".
const palabras = (s: string) =>
  normalizar(s)
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2 && !VACIAS.has(w))
    .map((w) => w.slice(0, 7));

/** How well a person fits: words of the position title in their roles count most, requirement words add. */
function afinidad(p: Persona, titulo: Set<string>, extra: Set<string>): number {
  const etapas = historialPorPersona.get(p.id) ?? [];
  const roles = new Set(palabras(`${p.rol_actual} ${etapas.map((e) => e.puesto).join(" ")}`));
  const resto = new Set(palabras(`${p.area} ${etapas.map((e) => `${e.area} ${e.descripcion}`).join(" ")}`));
  let n = 0;
  for (const k of titulo) if (roles.has(k)) n += 4;
  for (const k of extra) if (roles.has(k)) n += 2;
  else if (resto.has(k)) n += 1;
  return n;
}

// The recruiter of the demo (Pablo R., talent acquisition at Derporis) is in the network too.
const RECLUTADOR = personas.find((p) => p.nombre_ficticio === "Pablo R." && p.rol_actual.toLowerCase().includes("talent"))?.id;

export function aspirantes(pos: Posicion, plataforma: string, cuantos = 5): Aspirante[] {
  const titulo = new Set(palabras(pos.titulo));
  const extra = new Set(pos.requisitos.flatMap((r) => r.palabras.flatMap(palabras)).filter((w) => !titulo.has(w)));
  const yaEstan = new Set([RECLUTADOR, ...pos.candidatos.map((c) => c.personaId)].filter(Boolean));
  const ordenadas = personas
    .filter((p) => !yaEstan.has(p.id) && (historialPorPersona.get(p.id)?.length ?? 0) >= 2)
    .map((p) => ({ p, a: afinidad(p, titulo, extra), h: hash(`${pos.id}:${plataforma}:${p.id}`) }))
    .filter((x) => x.a >= 2)
    .sort((x, y) => y.a - x.a || x.h - y.h);
  // Mostly good fits plus one weaker one, as a real inbox looks.
  const elegidas = [...ordenadas.slice(0, cuantos - 1), ...ordenadas.slice(cuantos + 4, cuantos + 5)].slice(0, cuantos);
  const hoy = new Date("2026-12-12T09:00:00Z").getTime();
  return elegidas.flatMap(({ p, h }) => {
    const cv = construirCv(p.id, h % 5 < 2); // about two in five carry lies
    if (!cv) return [];
    const [nombre, ...resto] = p.nombre_ficticio.split(" ");
    const usuario = normalizar(`${nombre}.${resto.join("")}`).replace(/[^a-z.]/g, "");
    return [
      {
        persona: p,
        cv,
        semilla: h,
        aplicado: new Date(hoy - (h % (14 * 24)) * 3600_000),
        fase: (["nuevo", "nuevo", "cribado", "entrevista"] as const)[h % 4],
        email: `${usuario}@ejemplo.test`,
        telefono: `+34 6${String(h % 100000000).padStart(8, "0")}`,
      },
    ];
  });
}

/** Splits "Nombre A." style names into first and last name fields, as every ATS stores them. */
export function partes(nombreCompleto: string) {
  const [nombre, ...resto] = nombreCompleto.split(" ");
  return { nombre, apellidos: resto.join(" ") };
}

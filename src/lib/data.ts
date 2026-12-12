// Nova's synthetic hackathon dataset (data/*.json), loaded once per server process.
import respuestasJson from "../../data/respuestas.json";
import historialJson from "../../data/historial_laboral.json";
import empresasJson from "../../data/empresas.json";
import relacionesJson from "../../data/relaciones.json";

export interface Persona {
  id: string;
  nombre_ficticio: string;
  genero: string;
  ciudad: string;
  rol_actual: string;
  seniority: string;
  anos_experiencia_total: number;
  formacion: string;
  trayectoria: string;
  area: string;
  comunidad_autonoma: string;
}

export interface Etapa {
  persona_id: string;
  orden: number;
  empresa_id: string; // "" when self-employed
  empresa: string;
  descripcion: string;
  area: string;
  ciudad: string;
  puesto: string;
  inicio: string;
  fin: string; // "" when current
  actual: string;
}

export interface Empresa {
  empresa_id: string;
  nombre: string;
  descripcion: string;
  area: string;
  tamano: string;
  ciudad: string;
  tipo: string;
}

export interface Relacion {
  persona_a: string;
  persona_b: string;
  tipo_relacion: string;
  contexto: string;
  desde: number;
  ultimo_contacto: string;
  cercania: string;
  confianza_para_pedir_ayuda: string;
}

export const personas = respuestasJson as unknown as Persona[];
export const historial = (historialJson as unknown as Etapa[]).map((e) => ({
  ...e,
  empresa_id: e.empresa_id ?? "",
  fin: e.fin ?? "",
}));
export const empresas = empresasJson as unknown as Empresa[];
export const relaciones = relacionesJson as unknown as Relacion[];

export const personaPorId = new Map(personas.map((p) => [p.id, p]));
export const empresaPorId = new Map(empresas.map((e) => [e.empresa_id, e]));

export const historialPorPersona = new Map<string, Etapa[]>();
export const historialPorEmpresa = new Map<string, Etapa[]>();
for (const e of historial) {
  if (!historialPorPersona.has(e.persona_id)) historialPorPersona.set(e.persona_id, []);
  historialPorPersona.get(e.persona_id)!.push(e);
  if (e.empresa_id) {
    if (!historialPorEmpresa.has(e.empresa_id)) historialPorEmpresa.set(e.empresa_id, []);
    historialPorEmpresa.get(e.empresa_id)!.push(e);
  }
}
for (const etapas of historialPorPersona.values()) etapas.sort((a, b) => a.orden - b.orden);

/** Relations are valid both ways. */
export const vecinos = new Map<string, Map<string, Relacion>>();
for (const r of relaciones) {
  for (const [a, b] of [
    [r.persona_a, r.persona_b],
    [r.persona_b, r.persona_a],
  ]) {
    if (!vecinos.has(a)) vecinos.set(a, new Map());
    vecinos.get(a)!.set(b, r);
  }
}

/**
 * English labels for the dataset's closed value sets (relation type, closeness, willingness to help,
 * company size), for display only. The data itself stays as it is.
 */
const EN: Record<string, string> = {
  "Contacto online sin trato": "Online contact, no real dealings",
  "Compañeros/as de estudios": "Classmates",
  "Amigos/as o conocidos/as de la ciudad": "Friends or acquaintances in the city",
  "Excompañeros/as": "Former colleagues",
  "Se conocieron en eventos o comunidades del sector": "Met at industry events or communities",
  "Compañeros/as de trabajo ahora": "Current colleagues",
  "Recruiter y candidato/a": "Recruiter and candidate",
  "Cliente o proveedor": "Client or supplier",
  Débil: "Weak",
  Media: "Medium",
  Fuerte: "Strong",
  No: "No",
  Quizá: "Maybe",
  Sí: "Yes",
  "Gran empresa (250+)": "Large company (250+)",
  "Pyme (50-250)": "Mid-size company (50-250)",
  "Pequeña empresa o startup (<50)": "Small company or startup (<50)",
  "Sector público": "Public sector",
  "Universidad / centro de investigación": "University / research centre",
  "ONG / tercer sector": "NGO / non-profit",
};
export const enIngles = (valor: string) => EN[valor] ?? valor;

/** Lowercase, no accents, no legal suffixes: for matching company and person names. */
export function normalizar(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\b(s\.?\s?l\.?u?|s\.?\s?a\.?|sociedad limitada|grupo|group|spain|espana)\b/g, " ")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const empresasNorm = empresas.map((e) => ({ e, n: normalizar(e.nombre) }));

/** Finds a company of the registry by name: exact first, then one name containing the other. */
const mesesDe = (ym: string | null | undefined, porDefecto: number) => {
  const m = /^(\d{4})-(\d{2})/.exec(ym ?? "");
  return m ? Number(m[1]) * 12 + Number(m[2]) - 1 : porDefecto;
};

/**
 * The company of a CV stage. A shortened name ("Marenta", "Restaurante") would match whichever registry
 * company contains it first; when we know whose CV it is, it is the employer of their own history whose
 * name starts that way and whose dates overlap the stage, if there is exactly one.
 */
export function empresaDeEtapa(
  x: { empresa: string; inicio: string | null; fin: string | null },
  personaId: string | null | undefined,
): Empresa | null {
  const n = normalizar(x.empresa);
  if (!n) return null;
  const exacta = empresasNorm.find((e) => e.n === n);
  if (exacta) return exacta.e;
  if (personaId) {
    const hoy = 2026 * 12 + 11;
    const ini = mesesDe(x.inicio, 0);
    const fin = mesesDe(x.fin, hoy);
    const suyas = (historialPorPersona.get(personaId) ?? []).filter((e) => {
      if (!e.empresa_id || !` ${normalizar(e.empresa)} `.startsWith(` ${n} `)) return false;
      return Math.min(fin, mesesDe(e.fin, hoy)) - Math.max(ini, mesesDe(e.inicio, 0)) >= 0;
    });
    const ids = [...new Set(suyas.map((e) => e.empresa_id))];
    if (ids.length === 1) return empresaPorId.get(ids[0]) ?? null;
  }
  return buscarEmpresa(x.empresa);
}

export function buscarEmpresa(nombre: string): Empresa | null {
  const n = normalizar(nombre);
  if (!n) return null;
  const exacta = empresasNorm.find((x) => x.n === n);
  if (exacta) return exacta.e;
  const parcial = empresasNorm.find(
    (x) => x.n.length >= 5 && n.length >= 5 && (n.includes(x.n) || x.n.includes(n)),
  );
  return parcial?.e ?? null;
}

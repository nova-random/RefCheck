// Builds the fictional CV database from the kit. Two outputs:
//   1. data/cvs/demo/      three PDFs for the live demo: one faithful, one embellished, one heavily falsified.
//   2. data/cvs/cvs.json   the other 197 CVs as JSON (text + structured claims), as a candidate would submit them.
// data/cvs/verdad.json is the ground truth of all 200: class and every distortion, with the kit row that backs it.
// Three classes: "veraz" (faithful to the history, with the harmless mess of a real CV),
// "adornado" (things a witness would nuance) and "falso" (things that never happened).
// What gets distorted is decided here, with a fixed seed, so the labels are exact.
//
// Run from the repo root:
//   npx tsx scripts/cvs/generar.ts
//   npx tsx scripts/cvs/generar.ts --pdf R132,R107,R198     people for the three PDFs: veraz, adornado, falso
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { empresas, historialPorEmpresa, historialPorPersona, personas, type Persona } from "../../src/lib/data";
import { rangoPuesto } from "../../src/lib/checks";
import type { CvClaims } from "../../src/lib/types";
import { PLANTILLAS, type Vista } from "./plantillas";
import contenidoJson from "./contenido.json";

const RAIZ = process.cwd();
const SALIDA = path.join(RAIZ, "data", "cvs");
const CHROME = process.env.CHROME_BIN || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
/** Nova-derived profiles live outside the repo: they come from real (pseudonymised) profiles. */
const NOVA = process.env.NOVA_PERFILES || path.resolve(RAIZ, "../../nova_perfiles.json");

type Clase = "veraz" | "adornado" | "falso";
type Gravedad = "inocua" | "adorno" | "mentira";

interface ContenidoEtapa {
  tareas?: string[];
  logro?: { real: string; inflado: string };
}
interface Contenido {
  resumen?: string;
  competencias?: string[];
  idiomas?: string[];
  etapas?: Record<string, ContenidoEtapa>;
}
const contenido = contenidoJson as unknown as Record<string, Contenido>;

interface EtapaCv {
  empresa: string;
  empresa_id: string;
  puesto: string;
  /** Title in the kit before any distortion ("" when the stage is invented). */
  puestoKit: string;
  ciudad: string;
  inicio: string; // YYYY-MM
  fin: string | null;
  desc: string;
  tareas: string[];
  logro: string | null;
  logroInflado: string | null;
  /** `orden` in historial_laboral, null when the stage is invented. */
  orden: number | null;
}

/** One departure from the history. `etapa` indexes claims.experiencias (chronological). */
export interface Distorsion {
  tipo: string;
  gravedad: Gravedad;
  etapa: number | null;
  afirmado: string;
  verdad: string;
  evidencia: string[];
}
type Pendiente = Omit<Distorsion, "etapa"> & { ref: EtapaCv | null };

interface Borrador {
  p: Persona;
  mujer: boolean;
  etapas: EtapaCv[];
  anos: number | null;
  titular: string;
  formacion: string[];
  soloAnos: boolean;
  dist: Pendiente[];
}

// ---------- helpers ----------
const aM = (ym: string) => Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)) - 1;
const deM = (m: number) => `${Math.floor(m / 12)}-${String((m % 12) + 1).padStart(2, "0")}`;
const HOY = aM("2026-12");
const finM = (e: EtapaCv) => (e.fin ? aM(e.fin) : HOY);

function hash(s: string): number {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return h;
}
function rng(semilla: string) {
  let a = hash(semilla);
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
type Rnd = () => number;
const elige = <T>(r: Rnd, xs: T[]): T => xs[Math.floor(r() * xs.length)];
function baraja<T>(r: Rnd, xs: T[]): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const ciudadVisible = (c: string) => c.replace(/^Extranjero \((.+)\)$/, "$1");
const slug = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ".")
    .replace(/^\.|\.$/g, "");

// ---------- base CV, straight from the kit ----------
function base(p: Persona): Borrador {
  const c = contenido[p.id];
  const etapas: EtapaCv[] = (historialPorPersona.get(p.id) ?? []).map((e) => {
    const ce = c?.etapas?.[String(e.orden)];
    return {
      empresa: e.empresa_id ? e.empresa : "Por cuenta propia",
      empresa_id: e.empresa_id,
      puesto: e.puesto,
      puestoKit: e.puesto,
      ciudad: e.ciudad,
      inicio: e.inicio,
      fin: e.fin || null,
      desc: e.empresa_id ? e.descripcion : "",
      tareas: ce?.tareas ?? [],
      logro: ce?.logro?.real ?? null,
      logroInflado: ce?.logro?.inflado ?? null,
      orden: e.orden,
    };
  });
  return {
    p,
    mujer: p.genero === "Mujer",
    etapas,
    anos: p.anos_experiencia_total,
    titular: p.rol_actual,
    formacion: p.formacion ? p.formacion.split(" + ").map((f) => f.trim().replace(/^./, (x) => x.toUpperCase())) : [],
    soloAnos: false,
    dist: [],
  };
}
const fila = (b: Borrador, e?: EtapaCv) => (e?.orden ? `historial ${b.p.id}#${e.orden}` : `historial ${b.p.id}`);
const rango = (e: EtapaCv) => `${e.inicio} – ${e.fin ?? "actualidad"}`;

// ---------- harmless variations (class "veraz") ----------
function soloAnos(b: Borrador): boolean {
  b.soloAnos = true;
  b.dist.push({ tipo: "solo_anos", gravedad: "inocua", ref: null, afirmado: "Las fechas aparecen solo con el año", verdad: "El historial tiene mes y año", evidencia: [fila(b)] });
  return true;
}
function omiteEtapaCorta(b: Borrador): boolean {
  if (b.etapas.length < 3) return false;
  const corta = b.etapas.find((e) => e.fin && aM(e.fin) - aM(e.inicio) <= 10);
  if (!corta) return false;
  b.etapas = b.etapas.filter((e) => e !== corta);
  b.dist.push({ tipo: "etapa_corta_omitida", gravedad: "inocua", ref: null, afirmado: "No menciona una etapa breve", verdad: `${corta.puesto} en ${corta.empresa} (${rango(corta)})`, evidencia: [fila(b, corta)] });
  return true;
}
const NO_ABREVIAR = /^(grupo|hospital|asesor[ií]a|agencia|tiendas|talleres|construcciones|fundaci[oó]n|estudio|cooperativa|hotel|cl[ií]nica|colegio|universidad|ayuntamiento|bodegas?)$/i;
function empresaAbreviada(b: Borrador): boolean {
  const e = b.etapas.find((x) => {
    const [primera, ...resto] = x.empresa.split(" ");
    return x.empresa_id && resto.length > 0 && primera.length >= 6 && !NO_ABREVIAR.test(primera);
  });
  if (!e) return false;
  const completo = e.empresa;
  e.empresa = completo.split(" ")[0];
  b.dist.push({ tipo: "empresa_abreviada", gravedad: "inocua", ref: e, afirmado: `Escribe "${e.empresa}"`, verdad: `La empresa se llama "${completo}"`, evidencia: [`empresas ${e.empresa_id}`] });
  return true;
}

// ---------- embellishments (class "adornado") ----------
function subirUnEscalon(puesto: string, mujer: boolean): string | null {
  const beca = puesto.match(/^Becari[oa] (de|en) (.+)$/i);
  if (beca) return `${mujer ? "Técnica" : "Técnico"} ${beca[1]} ${beca[2]}`;
  const r = rangoPuesto(puesto);
  if (r === 1 && /\bjunior\b/i.test(puesto)) return puesto.replace(/\s*\bjunior\b/i, "").trim();
  if (r === 2) {
    const [nucleo, ...parentesis] = puesto.split(" (");
    return `${nucleo} senior${parentesis.length ? ` (${parentesis.join(" (")}` : ""}`;
  }
  if (r === 3 && /\bsenior\b/i.test(puesto)) return puesto.replace(/\bsenior\b/i, "principal");
  return null;
}
function puestoUnEscalon(b: Borrador): boolean {
  for (const e of [...b.etapas].reverse()) {
    const nuevo = subirUnEscalon(e.puesto, b.mujer);
    if (!nuevo || nuevo === e.puesto) continue;
    const antes = e.puesto;
    e.puesto = nuevo;
    if (!e.fin) b.titular = nuevo;
    b.dist.push({ tipo: "puesto_un_escalon", gravedad: "adorno", ref: e, afirmado: `"${nuevo}" en ${e.empresa}`, verdad: `El puesto era "${antes}"`, evidencia: [fila(b, e)] });
    return true;
  }
  return false;
}
function fechasRedondeadas(b: Borrador): boolean {
  const orden = [...b.etapas].sort((x, y) => aM(x.inicio) - aM(y.inicio));
  for (let i = 0; i < orden.length - 1; i++) {
    const a = orden[i];
    const sig = orden[i + 1];
    if (!a.fin) continue;
    const hueco = aM(sig.inicio) - aM(a.fin) - 1;
    if (hueco >= 2 && hueco <= 9) {
      const antes = a.fin;
      a.fin = deM(aM(sig.inicio) - 1);
      b.dist.push({ tipo: "fechas_redondeadas", gravedad: "adorno", ref: a, afirmado: `${a.empresa} hasta ${a.fin}, sin hueco con la etapa siguiente`, verdad: `Terminó en ${antes}: hubo ${hueco} meses sin empleo registrado`, evidencia: [fila(b, a), fila(b, sig)] });
      return true;
    }
  }
  const primera = orden[0];
  if (!primera) return false;
  const antes = primera.inicio;
  primera.inicio = deM(aM(antes) - 5);
  b.dist.push({ tipo: "fechas_redondeadas", gravedad: "adorno", ref: primera, afirmado: `${primera.empresa} desde ${primera.inicio}`, verdad: `Empezó en ${antes} (5 meses después)`, evidencia: [fila(b, primera)] });
  return true;
}
function logroInflado(b: Borrador): boolean {
  const e = [...b.etapas].reverse().find((x) => x.logro && x.logroInflado);
  if (!e) return false;
  const real = e.logro!;
  e.logro = e.logroInflado;
  b.dist.push({ tipo: "logro_inflado", gravedad: "adorno", ref: e, afirmado: e.logro!, verdad: real, evidencia: [`contenido ${b.p.id}#${e.orden}`] });
  return true;
}
function anosRedondeados(b: Borrador): boolean {
  const real = b.p.anos_experiencia_total;
  b.anos = real + 2;
  b.dist.push({ tipo: "anos_redondeados", gravedad: "adorno", ref: null, afirmado: `${b.anos} años de experiencia`, verdad: `Declaró ${real} años`, evidencia: [`respuestas ${b.p.id}.anos_experiencia_total`] });
  return true;
}

// ---------- lies (class "falso") ----------
const EMPRESAS_FALSAS = ["Vertexia Global Partners", "Quantiva Consulting", "Helixmont Advisory", "Brightlane Ventures", "Norvalis Ibérica", "Grupo Altamar Sistemas", "Ardentia Solutions", "Coresfera Servicios Integrales", "Lumenia Proyectos", "Tecnoval Atlántica", "Iberprisma", "Sendaverde Gestión"];
const TITULOS_FALSOS = ["MBA Executive", "Máster en Dirección de Proyectos (PMP)", "Máster en Dirección y Gestión de Empresas", "Posgrado en Transformación Digital", "Máster en Liderazgo y Gestión de Equipos", "Programa de Desarrollo Directivo (PDD)"];
const DIRECCION_POR_AREA: Record<string, string> = {
  Tecnología: "tecnología",
  Salud: "servicios asistenciales",
  "Finanzas y seguros": "finanzas",
  "Construcción e inmobiliaria": "proyectos",
  "Cultura, medios y diseño": "producción",
  "Retail y moda": "ventas",
  "Derecho y consultoría": "consultoría",
  "Marketing y RR. HH.": "marketing y personas",
  Logística: "logística",
};
/** Title for an invented stage: the one of the real stage closest in time, never a top-level title. */
function puestoParaInventada(b: Borrador, mes: number, real: boolean): string {
  const reales = b.etapas.filter((e) => e.orden !== null);
  const cercana = [...reales].sort((x, y) => Math.abs(aM(x.inicio) - mes) - Math.abs(aM(y.inicio) - mes))[0];
  const puesto = cercana?.puestoKit ?? b.p.rol_actual;
  if (/^Becari/i.test(puesto)) return subirUnEscalon(puesto, b.mujer) ?? puesto;
  if (rangoPuesto(puesto) >= 5) return real ? (b.mujer ? "Adjunta a dirección" : "Adjunto a dirección") : b.mujer ? "Consultora senior" : "Consultor senior";
  return puesto.split(" (")[0];
}
const primerMes = (b: Borrador) => Math.min(...b.etapas.map((e) => aM(e.inicio)));

function empresaInventada(b: Borrador, r: Rnd): boolean {
  if (!b.etapas.length) return false;
  const fin = primerMes(b) - 2;
  const e: EtapaCv = { empresa: elige(r, EMPRESAS_FALSAS), empresa_id: "", puesto: puestoParaInventada(b, fin, false), puestoKit: "", ciudad: b.p.ciudad, inicio: deM(fin - 18 - Math.floor(r() * 10)), fin: deM(fin), desc: "", tareas: [], logro: null, logroInflado: null, orden: null };
  b.etapas.unshift(e);
  b.dist.push({ tipo: "empresa_inventada", gravedad: "mentira", ref: e, afirmado: `${e.puesto} en ${e.empresa} (${rango(e)})`, verdad: "La empresa no existe y la etapa no consta", evidencia: [fila(b)] });
  return true;
}
function etapaEnEmpresaReal(b: Borrador, r: Rnd): boolean {
  if (!b.etapas.length) return false;
  const propias = new Set(b.etapas.map((e) => e.empresa_id));
  const mismas = empresas.filter((e) => e.area === b.p.area && !propias.has(e.empresa_id));
  const conTestigos = mismas.filter((e) => (historialPorEmpresa.get(e.empresa_id)?.length ?? 0) >= 2);
  const candidatas = conTestigos.length ? conTestigos : mismas;
  if (!candidatas.length) return false;
  const emp = elige(r, candidatas);
  const orden = [...b.etapas].sort((x, y) => aM(x.inicio) - aM(y.inicio));
  let inicio: number | null = null;
  let fin: number | null = null;
  for (let i = 0; i < orden.length - 1; i++) {
    const hueco = aM(orden[i + 1].inicio) - finM(orden[i]) - 1;
    if (orden[i].fin && hueco >= 12) {
      inicio = finM(orden[i]) + 1;
      fin = aM(orden[i + 1].inicio) - 1;
      break;
    }
  }
  if (inicio === null || fin === null) {
    fin = primerMes(b) - 1;
    inicio = fin - 14 - Math.floor(r() * 10);
  }
  const e: EtapaCv = { empresa: emp.nombre, empresa_id: emp.empresa_id, puesto: puestoParaInventada(b, fin, true), puestoKit: "", ciudad: emp.ciudad === "Varias ciudades" ? b.p.ciudad : emp.ciudad, inicio: deM(inicio), fin: deM(fin), desc: emp.descripcion, tareas: [], logro: null, logroInflado: null, orden: null };
  b.etapas.push(e);
  const testigos = (historialPorEmpresa.get(emp.empresa_id) ?? []).filter((h) => aM(h.inicio) <= fin! && (h.fin ? aM(h.fin) : HOY) >= inicio!).map((h) => h.persona_id);
  b.dist.push({ tipo: "etapa_en_empresa_real", gravedad: "mentira", ref: e, afirmado: `${e.puesto} en ${e.empresa} (${rango(e)})`, verdad: `La empresa existe, pero nunca trabajó allí${testigos.length ? `. Estaban entonces: ${[...new Set(testigos)].join(", ")}` : ""}`, evidencia: [fila(b), `empresas ${emp.empresa_id}`] });
  return true;
}
function tituloFalso(b: Borrador, r: Rnd): boolean {
  const titulo = elige(r, TITULOS_FALSOS);
  b.formacion.unshift(titulo);
  b.dist.push({ tipo: "titulo_falso", gravedad: "mentira", ref: null, afirmado: titulo, verdad: `Su formación es: ${b.p.formacion || "sin datos"}`, evidencia: [`respuestas ${b.p.id}.formacion`] });
  return true;
}
function puestoDosEscalones(b: Borrador): boolean {
  const e = [...b.etapas].reverse().find((x) => x.orden !== null && x.empresa_id && rangoPuesto(x.puesto) <= 4);
  if (!e) return false;
  const antes = e.puesto;
  e.puesto = `${b.mujer ? "Directora" : "Director"} de ${DIRECCION_POR_AREA[b.p.area] ?? "operaciones"}`;
  if (!e.fin) b.titular = e.puesto;
  b.dist.push({ tipo: "puesto_dos_escalones", gravedad: "mentira", ref: e, afirmado: `"${e.puesto}" en ${e.empresa}`, verdad: `El puesto era "${antes}"`, evidencia: [fila(b, e)] });
  return true;
}
function fechasEstiradas(b: Borrador, r: Rnd): boolean {
  const reales = b.etapas.filter((x) => x.orden !== null && x.empresa_id);
  const e = reales.find((x) => x.fin) ?? reales[0];
  if (!e) return false;
  const antes = e.inicio;
  const meses = 18 + Math.floor(r() * 7);
  e.inicio = deM(aM(antes) - meses);
  b.dist.push({ tipo: "fechas_estiradas", gravedad: "mentira", ref: e, afirmado: `${e.empresa} desde ${e.inicio}`, verdad: `Empezó en ${antes} (${meses} meses después)`, evidencia: [fila(b, e)] });
  return true;
}
function anosInflados(b: Borrador): boolean {
  const real = b.p.anos_experiencia_total;
  b.anos = real + 5;
  b.dist.push({ tipo: "anos_inflados", gravedad: "mentira", ref: null, afirmado: `${b.anos} años de experiencia`, verdad: `Declaró ${real} años`, evidencia: [`respuestas ${b.p.id}.anos_experiencia_total`] });
  return true;
}

type Nivel = "normal" | "demo";
function distorsionar(b: Borrador, clase: Clase, r: Rnd, nivel: Nivel) {
  if (nivel === "demo") {
    // The three demo PDFs are clear-cut: nothing touched, three embellishments, six lies.
    if (clase === "adornado") for (const f of [puestoUnEscalon, logroInflado, fechasRedondeadas]) f(b);
    if (clase === "falso") {
      for (const f of [tituloFalso, puestoDosEscalones, fechasEstiradas, anosInflados]) f(b, r);
      etapaEnEmpresaReal(b, r);
      empresaInventada(b, r);
    }
    return;
  }
  if (clase === "veraz") {
    if (r() < 0.3) soloAnos(b);
    if (r() < 0.35) omiteEtapaCorta(b);
    if (r() < 0.3) empresaAbreviada(b);
    if (r() < 0.4) b.anos = null; // many honest CVs do not state the years
    return;
  }
  if (clase === "adornado") {
    const objetivo = 2 + (r() < 0.5 ? 1 : 0);
    let hechas = 0;
    for (const f of baraja(r, [puestoUnEscalon, fechasRedondeadas, logroInflado, anosRedondeados])) {
      if (hechas >= objetivo) break;
      if (f(b)) hechas++;
    }
    if (r() < 0.2) empresaAbreviada(b);
  } else {
    const objetivo = 1 + (r() < 0.5 ? 1 : 0);
    let hechas = 0;
    for (const f of baraja(r, [tituloFalso, puestoDosEscalones, fechasEstiradas, anosInflados])) {
      if (hechas >= objetivo) break;
      if (f(b, r)) hechas++;
    }
    // Invented stages go last, so they are placed around the dates already stretched.
    const inventada = r() < 0.5;
    const ambas = r() < 0.2;
    if (inventada || ambas) empresaInventada(b, r);
    if (!inventada || ambas) etapaEnEmpresaReal(b, r) || empresaInventada(b, r);
  }
  if (!b.dist.some((d) => d.tipo.startsWith("anos_")) && r() < 0.5) b.anos = null;
}

// ---------- rendering ----------
const MESES = ["ene.", "feb.", "mar.", "abr.", "may.", "jun.", "jul.", "ago.", "sep.", "oct.", "nov.", "dic."];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
type Formato = "mm/aaaa" | "mes aaaa" | "aaaa";
function fecha(ym: string | null, f: Formato, actual: string, en = false): string {
  if (!ym) return actual;
  const [a, m] = ym.split("-");
  if (f === "aaaa") return a;
  if (f === "mm/aaaa") return `${m}/${a}`;
  return `${(en ? MONTHS : MESES)[Number(m) - 1]} ${a}`;
}
const COLORES = ["#1f4e79", "#2f5d50", "#7a2e2e", "#3b3b6d", "#8a5a12", "#0f5c6e", "#4a4a4a", "#5b2a6e"];
const TITULOS_ES = [
  { perfil: "Perfil", exp: "Experiencia profesional", form: "Formación", comp: "Competencias", idi: "Idiomas" },
  { perfil: "Sobre mí", exp: "Experiencia laboral", form: "Formación académica", comp: "Conocimientos", idi: "Idiomas" },
  { perfil: "Resumen profesional", exp: "Trayectoria", form: "Estudios", comp: "Habilidades", idi: "Idiomas" },
];
const TITULOS_EN = { perfil: "Profile", exp: "Experience", form: "Education", comp: "Skills", idi: "Languages" };
const NOMBRES_FICHERO = [
  (n: string) => `CV_${n.replace(/[ .]+/g, "_").replace(/_$/, "")}`,
  (n: string) => `${n.replace(/\./g, "")} - Curriculum`,
  (n: string) => `curriculum-${slug(n).replace(/\./g, "-")}`,
  (n: string) => `CV ${n.replace(/\./g, "")} 2026`,
  (n: string) => `${n.replace(/[ .]+/g, "")}_CV`,
];

export interface CvGenerado {
  id: string;
  /** PDF path relative to data/cvs/, null when the CV only exists as JSON. */
  archivo: string | null;
  origen: "kit" | "nova";
  persona_id: string;
  clase: Clase;
  plantilla: string;
  claims: CvClaims;
  distorsiones: Distorsion[];
  texto: string;
}

const usados = new Set<string>();
function nombreFichero(nombre: string, r: Rnd): string {
  const baseNombre = elige(r, NOMBRES_FICHERO)(nombre);
  let n = baseNombre;
  for (let i = 2; usados.has(n.toLowerCase()); i++) n = `${baseNombre} (${i})`;
  usados.add(n.toLowerCase());
  return `${n}.pdf`;
}

function textoPlano(v: Vista): string {
  return [
    v.nombre.toUpperCase(),
    `${v.titular} · ${v.ciudad}`,
    "",
    v.resumen,
    "",
    v.t.exp.toUpperCase(),
    ...v.exp.flatMap((e) => [`${e.puesto} — ${e.empresa}${e.ciudad ? ` (${e.ciudad})` : ""}`, e.fechas, ...e.bullets.map((x) => `- ${x}`), ""]),
    v.t.form.toUpperCase(),
    ...v.formacion,
    ...(v.competencias.length ? ["", v.t.comp.toUpperCase(), v.competencias.join(", ")] : []),
    ...(v.idiomas.length ? ["", v.t.idi.toUpperCase(), v.idiomas.join(", ")] : []),
  ].join("\n");
}

function deKit(p: Persona, clase: Clase, plantilla: number, nivel: Nivel): { cv: CvGenerado; html: string } {
  const r = rng(`cv:${p.id}`);
  const b = base(p);
  distorsionar(b, clase, r, nivel);
  const c = contenido[p.id];

  const crono = [...b.etapas].sort((x, y) => aM(x.inicio) - aM(y.inicio) || finM(x) - finM(y));
  const experiencias = crono.map((e) => ({
    empresa: e.empresa,
    puesto: e.puesto,
    ciudad: ciudadVisible(e.ciudad) || null,
    inicio: b.soloAnos ? `${e.inicio.slice(0, 4)}-01` : e.inicio,
    fin: e.fin ? (b.soloAnos ? `${e.fin.slice(0, 4)}-12` : e.fin) : null,
    descripcion: e.desc || null,
  }));
  const claims: CvClaims = {
    nombre: p.nombre_ficticio,
    titular: b.titular,
    ciudad: p.ciudad,
    anos_experiencia_declarados: b.anos,
    experiencias,
    formacion: b.formacion,
    logros: crono.map((e) => e.logro).filter((x): x is string => Boolean(x)),
  };
  const distorsiones: Distorsion[] = b.dist.map(({ ref, ...d }) => ({ ...d, etapa: ref ? crono.indexOf(ref) : null }));

  const formato: Formato = b.soloAnos ? "aaaa" : elige(r, ["mm/aaaa", "mes aaaa"] as Formato[]);
  const actual = elige(r, ["actualidad", "presente", "hoy"]);
  const resumenBase = c?.resumen ?? p.trayectoria ?? "";
  const vista: Vista = {
    nombre: p.nombre_ficticio,
    titular: b.titular,
    ciudad: p.ciudad,
    email: `${slug(p.nombre_ficticio)}${1 + (hash(p.id) % 89)}@${elige(r, ["correo.example", "mail.example", "buzon.example"])}`,
    resumen: b.anos !== null ? `${b.anos} años de experiencia. ${resumenBase}` : resumenBase,
    exp: [...crono].reverse().map((e) => ({
      puesto: e.puesto,
      empresa: e.empresa,
      ciudad: ciudadVisible(e.ciudad),
      fechas: `${fecha(e.inicio, formato, actual)} – ${fecha(e.fin, formato, actual)}`,
      desc: e.desc,
      bullets: [...e.tareas, ...(e.logro ? [e.logro] : [])],
    })),
    formacion: b.formacion,
    competencias: c?.competencias ?? [],
    idiomas: c?.idiomas ?? [],
    color: elige(r, COLORES),
    t: elige(r, TITULOS_ES),
  };
  const pl = PLANTILLAS[plantilla % PLANTILLAS.length];
  return {
    cv: { id: "", archivo: null, origen: "kit", persona_id: p.id, clase, plantilla: pl.nombre, claims, distorsiones, texto: textoPlano(vista) },
    html: pl.render(vista),
  };
}

interface PerfilNova {
  id: string;
  nombre: string;
  titular: string;
  ciudad: string;
  idioma?: "es" | "en";
  anos?: number;
  experiencias: { empresa: string; puesto: string; ciudad: string; inicio: string; fin: string | null; descripcion: string }[];
  formacion: string[];
  competencias: string[];
}
/** Nova profiles are rendered as they are, always as "veraz": we never attach an invented lie to a real profile. */
function deNova(n: PerfilNova, plantilla: number): { cv: CvGenerado; html: string } {
  const r = rng(`cv:${n.id}`);
  const en = n.idioma === "en";
  const crono = [...n.experiencias].sort((x, y) => aM(x.inicio) - aM(y.inicio));
  const formato: Formato = elige(r, ["mm/aaaa", "mes aaaa"] as Formato[]);
  const actual = en ? "Present" : "actualidad";
  const vista: Vista = {
    nombre: n.nombre,
    titular: n.titular,
    ciudad: n.ciudad,
    email: `${slug(n.nombre)}${1 + (hash(n.id) % 89)}@correo.example`,
    resumen: "",
    exp: [...crono].reverse().map((e) => ({
      puesto: e.puesto,
      empresa: e.empresa,
      ciudad: e.ciudad,
      fechas: `${fecha(e.inicio, formato, actual, en)} – ${fecha(e.fin, formato, actual, en)}`,
      desc: "",
      bullets: e.descripcion ? e.descripcion.split(/(?<=\.)\s+/).filter(Boolean).slice(0, 4) : [],
    })),
    formacion: n.formacion,
    competencias: n.competencias,
    idiomas: [],
    color: elige(r, COLORES),
    t: en ? TITULOS_EN : TITULOS_ES[0],
  };
  const claims: CvClaims = {
    nombre: n.nombre,
    titular: n.titular,
    ciudad: n.ciudad,
    anos_experiencia_declarados: null,
    experiencias: crono.map((e) => ({ empresa: e.empresa, puesto: e.puesto, ciudad: e.ciudad || null, inicio: e.inicio, fin: e.fin, descripcion: e.descripcion || null })),
    formacion: n.formacion,
    logros: [],
  };
  const pl = PLANTILLAS[plantilla % PLANTILLAS.length];
  return {
    cv: { id: n.id, archivo: null, origen: "nova", persona_id: n.id, clase: "veraz", plantilla: pl.nombre, claims, distorsiones: [], texto: textoPlano(vista) },
    html: pl.render(vista),
  };
}

// ---------- which people, which class ----------
/** The three demo PDFs, in this order: veraz, adornado, falso. All three have witnesses inside the kit. */
const DEMO_POR_DEFECTO = ["R132", "R107", "R198"];
const CLASES_DEMO: Clase[] = ["veraz", "adornado", "falso"];
const PLANTILLAS_DEMO = [2, 5, 1]; // minimal, compacto, dos_columnas

/** What a candidate submits: no class, no person id, no hint of what was changed. */
const entregado = (c: CvGenerado) => ({ id: c.id, nombre: c.claims.nombre, texto: c.texto, cv: c.claims });

function main() {
  const args = process.argv.slice(2);
  const demo = args.includes("--pdf") ? args[args.indexOf("--pdf") + 1].split(",") : DEMO_POR_DEFECTO;
  if (demo.length !== 3 || demo.some((id) => !personas.find((p) => p.id === id))) throw new Error("--pdf necesita tres ids del kit: veraz, adornado, falso");

  rmSync(SALIDA, { recursive: true, force: true });
  const dirDemo = path.join(SALIDA, "demo");
  const dirHtml = path.join(SALIDA, ".html");
  mkdirSync(dirDemo, { recursive: true });
  mkdirSync(dirHtml, { recursive: true });

  // 1. The three PDFs.
  const todos: CvGenerado[] = [];
  demo.forEach((id, i) => {
    const p = personas.find((x) => x.id === id)!;
    const { cv, html } = deKit(p, CLASES_DEMO[i], PLANTILLAS_DEMO[i], "demo");
    cv.id = `demo-${CLASES_DEMO[i]}`;
    const fichero = nombreFichero(p.nombre_ficticio, rng(`fichero:${p.id}`));
    cv.archivo = `demo/${fichero}`;
    const fHtml = path.join(dirHtml, `${cv.id}.html`);
    writeFileSync(fHtml, html);
    execFileSync(CHROME, ["--headless=new", "--disable-gpu", "--no-pdf-header-footer", `--print-to-pdf=${path.join(dirDemo, fichero)}`, `file://${fHtml}`], { stdio: "ignore", timeout: 60_000 });
    todos.push(cv);
  });
  rmSync(dirHtml, { recursive: true, force: true });

  // 2. The other 197 as JSON: 79 veraces, 69 adornados and 49 falsos, so the 200 add up to 80, 70 and 50.
  const resto = baraja(rng("reparto-v1"), personas.filter((p) => !demo.includes(p.id)));
  const clases = baraja(rng("clases-v1"), [...Array(79).fill("veraz"), ...Array(69).fill("adornado"), ...Array(49).fill("falso")] as Clase[]);
  resto.forEach((p, i) => {
    const { cv } = deKit(p, clases[i], 0, "normal");
    cv.id = `cv-${String(i + 1).padStart(3, "0")}`;
    cv.plantilla = "";
    todos.push(cv);
  });

  writeFileSync(path.join(SALIDA, "cvs.json"), JSON.stringify(todos.filter((c) => !c.archivo).map(entregado), null, 2));
  writeFileSync(path.join(SALIDA, "verdad.json"), JSON.stringify(todos.map(({ texto, ...c }) => c), null, 2));

  // 3. Nova profiles: real (pseudonymised) people, so always "veraz" and written outside the repo.
  let nova = 0;
  if (existsSync(NOVA)) {
    const perfiles = JSON.parse(readFileSync(NOVA, "utf8")) as PerfilNova[];
    const cvsNova = perfiles.map((n) => entregado(deNova(n, 0).cv));
    nova = cvsNova.length;
    writeFileSync(path.join(path.dirname(NOVA), "nova_cvs.json"), JSON.stringify(cvsNova, null, 2));
  }

  const cuenta = (xs: CvGenerado[]) => Object.fromEntries(CLASES_DEMO.map((k) => [k, xs.filter((c) => c.clase === k).length]));
  console.log(`PDF de demo (data/cvs/demo/): ${todos.filter((c) => c.archivo).map((c) => `${c.clase} → ${c.archivo}`).join(" | ")}`);
  console.log(`data/cvs/cvs.json: ${todos.filter((c) => !c.archivo).length} CV`, cuenta(todos.filter((c) => !c.archivo)));
  console.log(`data/cvs/verdad.json: ${todos.length} CV`, cuenta(todos));
  if (nova) console.log(`${path.relative(RAIZ, path.join(path.dirname(NOVA), "nova_cvs.json"))}: ${nova} CV de Nova (fuera del repo)`);
}

main();

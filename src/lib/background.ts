// Education, certifications, languages and public footprint of a candidate, each checked against
// something other than the CV:
// - education and languages against the employers' records in data/registros_empresas (degrees on file,
//   performance reviews), when the person is in the network;
// - certifications against the issuer's public register, and the public footprint (articles, public
//   tenders, talks, professional registers) from the person's real job history. These two are simulated:
//   deterministic, plausible, and marked as such in the UI.
// Server only: it reads the records from disk.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { empresaPorId, historialPorPersona, normalizar, personaPorId } from "./data";
import type { CandidatoPos, Posicion } from "./positions";
import type { Antecedentes } from "./types";

// —— employers' records ——

interface Registro {
  empresa: string;
  titulos: string[];
  /** Language weaknesses mentioned in reviews, e.g. "Inglés en reuniones" (2025). */
  idiomas: { texto: string; anio: number }[];
}

interface Empleado {
  persona_id: string | null;
  titulacion_acreditada?: string[];
  evaluaciones?: { anio: number; areas_de_mejora?: string[] }[];
}

let registros: Map<string, Registro[]> | null = null;

function registrosDe(personaId: string): Registro[] {
  if (!registros) {
    registros = new Map();
    const dir = path.join(process.cwd(), "data", "registros_empresas");
    for (const f of readdirSync(dir).filter((x) => /^E\d+\.json$/.test(x))) {
      const e = JSON.parse(readFileSync(path.join(dir, f), "utf8")) as { nombre: string; empleados?: Empleado[] };
      for (const emp of e.empleados ?? []) {
        if (!emp.persona_id) continue;
        const idiomas = (emp.evaluaciones ?? []).flatMap((ev) =>
          (ev.areas_de_mejora ?? []).filter((a) => IDIOMA_EN_TEXTO.test(a)).map((texto) => ({ texto, anio: ev.anio })),
        );
        const r: Registro = { empresa: e.nombre, titulos: emp.titulacion_acreditada ?? [], idiomas };
        registros.set(emp.persona_id, [...(registros.get(emp.persona_id) ?? []), r]);
      }
    }
  }
  return registros.get(personaId) ?? [];
}

function h(s: string): number {
  let x = 2166136261;
  for (const c of s) x = Math.imul(x ^ c.charCodeAt(0), 16777619) >>> 0;
  return x;
}

// —— education ——

/** 0 nothing, 1 vocational, 2 degree, 3 master's, 4 doctorate. */
function nivelEstudios(t: string): number {
  const n = normalizar(t);
  if (/doctor|phd/.test(n)) return 4;
  if (/master|mba|posgrado|postgraduate|programa de desarrollo directivo|\bpdd\b|\bpdg\b|executive program/.test(n)) return 3;
  if (/grado|licenciatura|ingenieria|arquitectura|universitari|diplomatura|carrera|bachelor|degree|engineering|university/.test(n)) return 2;
  if (/\bfp\b|ciclo|formacion profesional|tecnico superior|bootcamp|vocational/.test(n)) return 1;
  return 0;
}

// Words that say what kind of degree it is, not what it is about.
const GENERICAS = new Set(
  "grado master licenciatura licenciado diplomatura doctorado posgrado postgrado universitario universitaria universidad ciclo formacion superior tecnico tecnica curso estudios titulo intensiva ingenieria ciencias aplicada aplicadas homologada homologado proceso curso degree bachelor bachelors masters university college diploma doctorate postgraduate vocational course studies engineering science sciences applied".split(" "),
);
const materia = (t: string) => normalizar(t).split(" ").filter((w) => w.length >= 4 && !GENERICAS.has(w));
const partesDe = (ts: string[]) => ts.flatMap((f) => f.split(/\s\+\s|,\s*/)).map((x) => x.trim()).filter(Boolean);

/** Same kind of degree (or higher) and about the same thing. */
function respalda(cv: string, acreditado: string): boolean {
  if (nivelEstudios(acreditado) < nivelEstudios(cv)) return false;
  const a = materia(cv);
  const b = new Set(materia(acreditado));
  return a.length ? a.some((w) => b.has(w)) : normalizar(acreditado).includes(normalizar(cv));
}

function estudios(formacion: string[], regs: Registro[]): Antecedentes["estudios"] {
  // The CV line with the highest degree; the dataset writes several in one line ("Grado + máster").
  const partes = partesDe(formacion);
  if (!partes.length) return null;
  const titulo = partes.reduce((a, b) => (nivelEstudios(b) > nivelEstudios(a) ? b : a));
  const conTitulos = regs.filter((r) => r.titulos.length);
  if (!conTitulos.length || !nivelEstudios(titulo))
    return { titulo, estado: "declarado", detalle: "None of their employers has their degrees on record." };
  const todos = conTitulos.flatMap((r) => partesDe(r.titulos).map((t) => ({ t, empresa: r.empresa })));
  const lista = [...new Set(todos.map((x) => x.t))].join(", ");
  const quien = [...new Set(conTitulos.map((r) => r.empresa))].join(" and ");
  // Every degree the CV claims, highest first: a made-up master's next to a real bachelor's is still made up.
  const titulos = [...new Set(partes)].filter((t) => nivelEstudios(t) >= 1).sort((a, b) => nivelEstudios(b) - nivelEstudios(a));
  const sinRespaldo = titulos.find((t) => !todos.some((x) => respalda(t, x.t)));
  if (sinRespaldo) return { titulo: sinRespaldo, estado: "no_coincide", detalle: `The CV says "${sinRespaldo}", but ${quien} only has on record: ${lista}.` };
  const ok = todos.find((x) => respalda(titulo, x.t))!;
  return { titulo, estado: "acreditado", detalle: `${ok.empresa} has it on record: ${ok.t}.` };
}

// —— languages ——

const IDIOMA_EN_TEXTO = /ingl[eé]s|franc[eé]s|alem[aá]n|italiano|portugu[eé]s|catal[aá]n|euskera|gallego/i;
const ALTO = /c1|c2|avanzad|advanced|bilingu|fluido|fluent|nativ|profesional|professional|proficien/;

/** Spanish stem of a language name, so an English CV ("English") still matches Spanish reviews ("Inglés"). */
const RAIZ_IDIOMA: Record<string, string> = {
  english: "ingl",
  french: "franc",
  german: "alema",
  italian: "itali",
  portuguese: "portu",
  catalan: "catal",
  basque: "euske",
  galician: "galle",
  spanish: "espan",
  castellano: "espan",
};
const raizIdioma = (idioma: string) => {
  const n = normalizar(idioma);
  return RAIZ_IDIOMA[n] ?? n.slice(0, 5);
};

function idiomas(lista: { idioma: string; nivel: string | null }[], regs: Registro[]): Antecedentes["idiomas"] {
  return lista.map((i) => {
    const alto = i.nivel ? ALTO.test(normalizar(i.nivel)) : false;
    const nombre = raizIdioma(i.idioma);
    const pega = regs.flatMap((r) => r.idiomas.filter((x) => normalizar(x.texto).includes(nombre)).map((x) => ({ ...x, empresa: r.empresa })));
    if (alto && pega.length && nombre !== "espan") {
      const u = pega.sort((a, b) => b.anio - a.anio)[0];
      return { ...i, estado: "en_duda", detalle: `Their ${u.anio} review at ${u.empresa} lists "${u.texto}" as an area to improve.` };
    }
    return { ...i, estado: "declarado", detalle: null };
  });
}

// —— certifications (simulated register lookup) ——

const EMISORES: [RegExp, string][] = [
  [/aws/i, "AWS Certification (Credly)"],
  [/kubernetes|cka/i, "Linux Foundation"],
  [/scrum/i, "Scrum.org"],
  [/pmp/i, "PMI"],
  [/cfa/i, "CFA Institute"],
  [/efa/i, "EFPA España"],
  [/gwo/i, "GWO (WINDA)"],
  [/prl/i, "Register of health and safety (PRL) technicians"],
  [/six sigma/i, "IASSC"],
  [/breeam/i, "BRE"],
  [/google/i, "Google"],
  [/hubspot/i, "HubSpot Academy"],
  [/shrm/i, "SHRM"],
  [/cipp/i, "IAPP"],
  [/adobe/i, "Adobe (Credly)"],
  [/drones|aesa/i, "AESA"],
  [/apics|cscp/i, "ASCM"],
];

function certificaciones(lista: string[], semilla: string | null, primerAnio: number): Antecedentes["certificaciones"] {
  return lista.map((nombre) => {
    const emisor = EMISORES.find(([re]) => re.test(nombre))?.[1] ?? "the issuer";
    // The register is simulated from our dataset: someone who isn't in it (a real CV) isn't looked up here.
    if (!semilla) return { nombre, emisor, estado: "sin_comprobar", detalle: `Not in our data: the ${emisor} registry wasn't checked here.` };
    const x = h(`${semilla}:${nombre}`);
    // Granted after the career started, and at least a year ago.
    const base = Math.min(Math.max(primerAnio, 2012), 2024);
    const desde = base + (x % Math.max(1, 2025 - base));
    const r = x % 10;
    if (r < 6) return { nombre, emisor, estado: "vigente", detalle: `Listed by ${emisor}: granted in ${desde}, still valid.` };
    if (r < 8)
      return { nombre, emisor, estado: "caducada", detalle: `Listed by ${emisor}: granted in ${desde}, expired in ${desde + 3} and not renewed.` };
    return { nombre, emisor, estado: "no_encontrada", detalle: `Not listed by ${emisor} under their name.` };
  });
}

// —— public footprint (simulated, from the real job history) ——

const PUBLICO_POR_AREA: [RegExp, Antecedentes["publico"][number]["tipo"][]][] = [
  [/construcci|energ|industria|sector p[uú]blico|log[ií]stica/i, ["concurso", "articulo"]],
  [/tecnolog|ciencia|datos/i, ["charla", "articulo"]],
  [/cultura|medios|dise|marketing/i, ["articulo", "charla"]],
  [/salud|educaci|derecho/i, ["articulo", "registro"]],
];

function publico(personaId: string): Antecedentes["publico"] {
  const etapas = historialPorPersona.get(personaId) ?? [];
  const p = personaPorId.get(personaId);
  const out: Antecedentes["publico"] = [];
  for (const e of etapas) {
    if (!e.empresa_id || out.length >= 3) continue;
    const x = h(`${personaId}:${e.orden}:publico`);
    if (x % 100 >= 45) continue; // most stages leave nothing public
    const area = `${e.area} ${empresaPorId.get(e.empresa_id)?.area ?? ""} ${p?.area ?? ""}`;
    const tipos = PUBLICO_POR_AREA.find(([re]) => re.test(area))?.[1] ?? ["articulo"];
    const tipo = tipos[x % tipos.length];
    const ini = Number(e.inicio.slice(0, 4));
    const fin = e.fin ? Number(e.fin.slice(0, 4)) : 2026;
    const anio = ini + (x % Math.max(1, fin - ini + 1));
    const t = {
      concurso: { titulo: `Named as ${e.puesto.toLowerCase()} on a public contract awarded to ${e.empresa}`, fuente: "Spanish Public Sector Procurement Platform" },
      articulo: { titulo: `Wrote an article as ${e.puesto.toLowerCase()} at ${e.empresa}`, fuente: `${e.empresa} blog or press` },
      charla: { titulo: `Gave a talk as ${e.puesto.toLowerCase()} at ${e.empresa}`, fuente: "Event video" },
      registro: { titulo: `On the professional register since ${anio}`, fuente: "Professional association register" },
    }[tipo];
    out.push({ tipo, ...t, anio, empresa: e.empresa });
  }
  return out;
}

// —— all together ——

export function antecedentes(c: CandidatoPos): Antecedentes | null {
  // Only once the CV has been checked: before that (or with verification off) we haven't looked anything up.
  if (!c.claims || c.estado !== "listo" || !c.resultado) return null;
  const anios = c.claims.experiencias.map((e) => Number(e.inicio.slice(0, 4))).filter((n) => n > 1950);
  const primerAnio = anios.length ? Math.min(...anios) : 2018;
  const personaId = c.personaId ?? c.resultado?.candidato?.persona_id ?? null;
  const regs = personaId ? registrosDe(personaId) : [];
  const enCv = new Set(c.claims.experiencias.map((e) => normalizar(e.empresa)));
  return {
    estudios: estudios(c.claims.formacion, regs),
    certificaciones: certificaciones(c.claims.certificaciones ?? [], personaId, primerAnio),
    idiomas: idiomas(c.claims.idiomas ?? [], regs),
    // Only what backs a job the CV claims: a public trace of a job left off the CV isn't a claim to check.
    publico: personaId ? publico(personaId).filter((p) => p.empresa && enCv.has(normalizar(p.empresa))) : [],
  };
}

/** The candidate as the API returns it: with its background computed (not stored). */
export function conAntecedentes(c: CandidatoPos): CandidatoPos {
  return { ...c, antecedentes: antecedentes(c) };
}

export function posicionConAntecedentes(p: Posicion): Posicion {
  return { ...p, candidatos: p.candidatos.map(conAntecedentes) };
}

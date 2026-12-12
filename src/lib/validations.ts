// "My validations": what a company answered about its own former employees.
// Another company in the network is checking a candidate's CV; the line that names this company comes here
// and is answered from its own records. The asker stays anonymous: the company only sees its former employee,
// the line and what it answered.
//
// Demo data, derived from the dataset: the requests are the lines of data/cvs/verdad.json that name the company,
// answered with data/registros_empresas (or the work history when the company has no record file).
// The dates of the requests are made up.
//
// SUPABASE: this file is the only place the screen gets its data from. `validacionesDe` is already async:
// swap its body for a query (one row per request: id, fecha, persona, dice, consta, resultado, motivo, via,
// filtered by the signed-in company through RLS) and keep the `MisValidaciones` shape. Nothing else changes.
import { readFileSync } from "node:fs";
import path from "node:path";
import { buscarEmpresa, historialPorEmpresa, personaPorId, type Empresa } from "./data";
import { registroDe } from "./registros";
import { posicionesEjemplo } from "./seed";
import type { CvClaims } from "./types";

export type Resultado = "verificada" | "matizada" | "desmentida" | "pendiente";

export interface Validacion {
  id: string;
  /** ISO date the request arrived. */
  fecha: string;
  persona: string;
  /** What the CV says. */
  dice: { puesto: string; fechas: string };
  /** What the company's records say; null when the person never worked here. */
  consta: { puesto: string; fechas: string; departamento: string | null } | null;
  resultado: Resultado;
  /** One line explaining the answer. */
  motivo: string;
  /** Answered from the HR records without anyone's intervention, or waiting for a person. */
  via: "registros" | "persona";
}

export interface MisValidaciones {
  empresa: string;
  sistema: string | null;
  /** True when the signed-in company has too few requests and another company is shown as an example. */
  ejemplo: boolean;
  validaciones: Validacion[];
}

interface CvVerdad {
  id: string;
  persona_id: string;
  claims: CvClaims;
  distorsiones: { tipo: string; etapa: number | null; afirmado: string; verdad: string }[];
}
let verdad: CvVerdad[] | null = null;
function cvs(): CvVerdad[] {
  verdad ??= JSON.parse(readFileSync(path.join(process.cwd(), "data", "cvs", "verdad.json"), "utf8")) as CvVerdad[];
  return verdad;
}

const MES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const mes = (ym: string | null) => (ym ? `${MES[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}` : "today");
const rango = (a: string, b: string | null) => `${mes(a)} – ${mes(b)}`;
const aMeses = (ym: string) => Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7));
function hash(s: string) {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return h;
}

function de(empresa: Empresa): Validacion[] {
  const registro = registroDe(empresa.empresa_id);
  const etapas = historialPorEmpresa.get(empresa.empresa_id) ?? [];
  const salida: Validacion[] = [];
  for (const cv of cvs()) {
    cv.claims.experiencias.forEach((x, i) => {
      if (buscarEmpresa(x.empresa)?.empresa_id !== empresa.empresa_id) return;
      const id = `${cv.id}-${i}`;
      const h = hash(id);
      const fecha = `2026-12-${String(1 + (h % 12)).padStart(2, "0")}T${String(8 + (h % 10)).padStart(2, "0")}:${String(h % 60).padStart(2, "0")}:00`;
      const dice = { puesto: x.puesto, fechas: rango(x.inicio, x.fin) };
      // The stage of this person here that overlaps the claimed dates the most.
      const fin = aMeses(x.fin ?? "2026-12");
      const propia = etapas
        .filter((e) => e.persona_id === cv.persona_id)
        .map((e) => ({ e, solape: Math.min(fin, aMeses(e.fin || "2026-12")) - Math.max(aMeses(x.inicio), aMeses(e.inicio)) }))
        .sort((a, b) => b.solape - a.solape)[0]?.e;
      const persona = personaPorId.get(cv.persona_id)?.nombre_ficticio ?? cv.claims.nombre;
      // The HR system only goes back to 2000: older lines wait for someone to look in the paper archive.
      if (x.fin && Number(x.fin.slice(0, 4)) < 2000) {
        salida.push({ id, fecha, persona, dice, consta: null, resultado: "pendiente", motivo: "Older than the HR system, which starts in 2000. Someone has to check the paper archive.", via: "persona" });
        return;
      }
      if (!propia) {
        salida.push({ id, fecha, persona, dice, consta: null, resultado: "desmentida", motivo: "No one by this name has ever been on the payroll.", via: "registros" });
        return;
      }
      const departamento = registro?.empleados.find((e) => e.persona_id === cv.persona_id)?.periodos.find((p) => p.fecha_alta === propia.inicio)?.departamento ?? null;
      const consta = { puesto: propia.puesto, fechas: rango(propia.inicio, propia.fin || null), departamento };
      const logro = cv.distorsiones.find((d) => d.etapa === i && d.tipo === "logro_inflado");
      const titulo = propia.puesto !== x.puesto;
      const desfase = Math.abs(aMeses(propia.inicio) - aMeses(x.inicio)) + Math.abs(aMeses(propia.fin || "2026-12") - fin);
      if (logro) salida.push({ id, fecha, persona, dice, consta, resultado: "pendiente", motivo: "The CV states an achievement the records cannot settle. Someone who was there has to answer.", via: "persona" });
      else if (titulo && /^(director|head|chief|vp)/i.test(x.puesto)) salida.push({ id, fecha, persona, dice, consta, resultado: "desmentida", motivo: "The records show no management post for this person.", via: "registros" });
      else if (titulo) salida.push({ id, fecha, persona, dice, consta, resultado: "matizada", motivo: "Employed here, under a different job title.", via: "registros" });
      else if (desfase >= 3) salida.push({ id, fecha, persona, dice, consta, resultado: "matizada", motivo: `Employed here, but the dates differ by ${desfase} months.`, via: "registros" });
      else salida.push({ id, fecha, persona, dice, consta, resultado: "verificada", motivo: "Title and dates match the records.", via: "registros" });
    });
  }
  return salida.sort((a, b) => b.fecha.localeCompare(a.fecha));
}

/** Example company for accounts whose own company has too few requests to show the screen. */
const EJEMPLO = "Motoria";

export async function validacionesDe(nombreEmpresa: string): Promise<MisValidaciones> {
  const propia = buscarEmpresa(nombreEmpresa);
  const propias = propia ? de(propia) : [];
  const ejemplo = propias.length < 4;
  const empresa = ejemplo ? buscarEmpresa(EJEMPLO)! : propia!;
  return {
    empresa: empresa.nombre,
    sistema: registroDe(empresa.empresa_id)?.sistema_rrhh ?? null,
    ejemplo,
    validaciones: ejemplo ? de(empresa) : propias,
  };
}

// ---------- the anonymous dashboard ----------
// Counts only: no names, no job titles, no askers ever leave this file for the screen.
export interface PanelValidaciones {
  empresa: string;
  sistema: string | null;
  ejemplo: boolean;
  /** Lines about this company's former employees that it answered for the network. */
  respondidas: number;
  /** Lines of this company's own candidates that other companies' records answered. */
  consumidas: number;
  porResultado: Record<Resultado, number>;
  automaticas: number;
  /** Lines received per day, oldest first. */
  porDia: { dia: string; n: number }[];
}

export async function panelDe(nombreEmpresa: string): Promise<PanelValidaciones> {
  const datos = await validacionesDe(nombreEmpresa);
  const v = datos.validaciones;
  const porResultado: Record<Resultado, number> = { verificada: 0, matizada: 0, desmentida: 0, pendiente: 0 };
  for (const x of v) porResultado[x.resultado]++;
  const porDia = Array.from({ length: 12 }, (_, i) => {
    const dia = `2026-12-${String(i + 1).padStart(2, "0")}`;
    return { dia, n: v.filter((x) => x.fecha.startsWith(dia)).length };
  });
  // What this company has used: the lines of its candidates that name a company with records in the network.
  let consumidas = 0;
  for (const p of posicionesEjemplo())
    for (const c of p.candidatos)
      for (const x of c.claims?.experiencias ?? []) {
        const e = buscarEmpresa(x.empresa);
        if (e && registroDe(e.empresa_id)) consumidas++;
      }
  return {
    empresa: datos.empresa,
    sistema: datos.sistema,
    ejemplo: datos.ejemplo,
    respondidas: v.length - porResultado.pendiente,
    consumidas,
    porResultado,
    automaticas: v.filter((x) => x.via === "registros").length,
    porDia,
  };
}

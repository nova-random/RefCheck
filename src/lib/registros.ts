// Per-company HR records ("empresa B" data), used to check CV claims. Read from
// data/registros_empresas/<id>.json and cached in memory.
import { readFileSync } from "node:fs";
import path from "node:path";

export interface PeriodoRegistro {
  puesto_oficial: string;
  departamento: string;
  fecha_alta: string;
  fecha_baja: string | null;
  tipo_contrato: string;
  evidencia: string;
}

export interface LogroRegistrado {
  anio: number;
  descripcion: string;
  papel: string;
}

export interface FeedbackCompanero {
  de_nombre: string;
  coincidencia: string;
  relacion: string;
  texto: string;
}

export interface EmpleadoRegistro {
  empleado_id: string;
  persona_id: string;
  nombre: string;
  titulacion_acreditada: string[];
  periodos: PeriodoRegistro[];
  logros_registrados: LogroRegistrado[];
  feedback_de_companeros: FeedbackCompanero[];
}

export interface RegistroEmpresa {
  empresa_id: string;
  nombre: string;
  nivel_de_respuesta: "completo" | "solo_fechas_y_puesto";
  sistema_rrhh: string;
  empleados: EmpleadoRegistro[];
}

const CARPETA = path.join(process.cwd(), "data", "registros_empresas");
const HOY = "2026-12"; // a null end date means "still there"
const cache = new Map<string, RegistroEmpresa | null>();

export function registroDe(empresaId: string): RegistroEmpresa | null {
  if (!/^[A-Za-z0-9_-]+$/.test(empresaId)) return null; // never build a path from arbitrary input
  if (cache.has(empresaId)) return cache.get(empresaId) ?? null;
  let registro: RegistroEmpresa | null = null;
  try {
    registro = JSON.parse(readFileSync(path.join(CARPETA, `${empresaId}.json`), "utf8")) as RegistroEmpresa;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
  }
  cache.set(empresaId, registro);
  return registro;
}

export function empleadoEn(empresaId: string, personaId: string): EmpleadoRegistro | null {
  return registroDe(empresaId)?.empleados.find((e) => e.persona_id === personaId) ?? null;
}

function meses(fecha: string): number {
  const [anio, mes] = fecha.split("-").map(Number);
  return anio * 12 + mes;
}

/** The period overlapping [inicio, fin] for the most months; null if none overlaps. */
export function periodoPara(
  empleado: EmpleadoRegistro,
  inicio: string,
  fin: string | null,
): PeriodoRegistro | null {
  let mejor: PeriodoRegistro | null = null;
  let mejorSolape = 0;
  for (const p of empleado.periodos) {
    const desde = Math.max(meses(inicio), meses(p.fecha_alta));
    const hasta = Math.min(meses(fin ?? HOY), meses(p.fecha_baja ?? HOY));
    const solape = hasta - desde + 1;
    if (solape > mejorSolape) {
      mejor = p;
      mejorSolape = solape;
    }
  }
  return mejor;
}

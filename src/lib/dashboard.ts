// What the Home page shows: the company's numbers, what needs attention and what happened lately.
// Pure, from the positions the browser already has.
import { candidatoSimulado, type CandidatoPos, type Posicion } from "./positions";
import { prioridad, type Prioridad } from "./priority";

export interface FilaCandidato {
  c: CandidatoPos;
  p: Posicion;
  prioridad: Prioridad;
  /** CV lines (job stages) nobody has confirmed yet, and lines the records contradict. */
  lineasPendientes: number;
  lineasContradichas: number;
  simulado: boolean;
}

export function filasCandidatos(posiciones: Posicion[]): FilaCandidato[] {
  return posiciones.flatMap((p) =>
    p.candidatos.map((c) => {
      const etapas = c.resultado?.etapas ?? [];
      return {
        c,
        p,
        prioridad: prioridad(c, p.requisitos),
        lineasPendientes: etapas.filter((e) => e.estado === "corroborable" || e.estado === "no_verificable").length,
        lineasContradichas: etapas.filter((e) => e.estado === "contradicha").length,
        simulado: candidatoSimulado(c) !== null,
      };
    }),
  );
}

export interface Cifras {
  trabajos: number;
  candidatos: number;
  comprobados: number;
  /** Requirement × checked candidate pairs, and how many of them the network confirms. */
  requisitos: number;
  requisitosValidados: number;
  lineasPendientes: number;
  lineasContradichas: number;
  validarPrimero: number;
  altoRiesgo: number;
  conReferentes: number;
}

export function cifras(posiciones: Posicion[], filas: FilaCandidato[]): Cifras {
  const comprobadas = filas.filter((f) => f.c.estado === "listo" && f.c.resultado);
  const coberturas = comprobadas.flatMap((f) => f.prioridad.coberturas);
  return {
    trabajos: posiciones.length,
    candidatos: filas.length,
    comprobados: comprobadas.length,
    requisitos: coberturas.length,
    requisitosValidados: coberturas.filter((x) => x.estado === "confirmado").length,
    lineasPendientes: filas.reduce((a, f) => a + f.lineasPendientes, 0),
    lineasContradichas: filas.reduce((a, f) => a + f.lineasContradichas, 0),
    validarPrimero: filas.filter((f) => f.prioridad.nivel === "alta").length,
    altoRiesgo: filas.filter((f) => f.c.resultado?.veredicto === "Alto riesgo").length,
    conReferentes: filas.filter((f) => (f.c.resultado?.referentes.length ?? 0) > 0).length,
  };
}

export interface Alerta {
  id: string;
  tono: "rojo" | "ambar" | "gris";
  titulo: string;
  detalle: string;
  href: string;
  accion: string;
}

const plural = (n: number, uno: string, varios = `${uno}s`) => `${n} ${n === 1 ? uno : varios}`;
const perfil = (f: FilaCandidato) => `/positions/${f.p.id}/candidates/${f.c.id}`;

/** What needs someone's attention, most urgent first. */
export function alertas(posiciones: Posicion[], filas: FilaCandidato[]): Alerta[] {
  const lista: Alerta[] = [];

  for (const f of filas.filter((f) => f.c.resultado?.veredicto === "Alto riesgo"))
    lista.push({
      id: `riesgo-${f.p.id}-${f.c.id}`,
      tono: "rojo",
      titulo: `${f.c.nombre} is high risk`,
      detalle: `${f.p.titulo} · ${f.prioridad.titular}`,
      href: perfil(f),
      accion: "Review",
    });

  for (const f of filas.filter((f) => f.lineasContradichas && f.c.resultado?.veredicto !== "Alto riesgo"))
    lista.push({
      id: `contradicha-${f.p.id}-${f.c.id}`,
      tono: "rojo",
      titulo: `${plural(f.lineasContradichas, "CV line")} of ${f.c.nombre} contradicted`,
      detalle: `${f.p.titulo} · the records say otherwise`,
      href: perfil(f),
      accion: "Review",
    });

  for (const f of filas.filter((f) => f.c.estado === "error"))
    lista.push({
      id: `error-${f.p.id}-${f.c.id}`,
      tono: "ambar",
      titulo: `${f.c.nombre}'s CV couldn't be checked`,
      detalle: `${f.p.titulo} · ${f.c.error ?? "try again from the job"}`,
      href: `/positions/${f.p.id}`,
      accion: "Open job",
    });

  for (const p of posiciones) {
    const sinComprobar = p.candidatos.filter((c) => c.estado === "pendiente").length;
    if (sinComprobar)
      lista.push({
        id: `pendientes-${p.id}`,
        tono: "ambar",
        titulo: `${plural(sinComprobar, "CV")} waiting to be checked`,
        detalle: p.titulo,
        href: `/positions/${p.id}`,
        accion: "Check",
      });
    if (p.requisitosEstado === "error" || p.requisitosEstado === "sin_leer")
      lista.push({
        id: `requisitos-${p.id}`,
        tono: "ambar",
        titulo: "Requirements not read yet",
        detalle: `${p.titulo} · without them we can't say what to validate first`,
        href: `/positions/${p.id}`,
        accion: "Open job",
      });
  }

  const pedidas = filas.filter((f) => f.c.autorizacion === "pedida");
  if (pedidas.length)
    lista.push({
      id: "autorizaciones",
      tono: "gris",
      titulo: `${plural(pedidas.length, "candidate")} still to give consent`,
      detalle: "We can't contact their referees until they do",
      href: "/candidates?status=consent",
      accion: "See them",
    });

  const vacios = posiciones.filter((p) => !p.candidatos.length);
  if (vacios.length)
    lista.push({
      id: "sin-candidatos",
      tono: "gris",
      titulo: `${plural(vacios.length, "job")} with no candidates`,
      detalle: vacios.map((p) => p.titulo).join(", "),
      href: vacios.length === 1 ? `/positions/${vacios[0].id}/add` : "/positions",
      accion: "Add candidates",
    });

  return lista;
}

const formato = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
export const cuando = (iso: string) => formato.format(new Date(iso));

// —— figures for the charts ——

export type Veredicto = "Consistente" | "Revisar" | "Alto riesgo" | "sin";

/** Each job's candidates by verdict. */
export function veredictosPorTrabajo(posiciones: Posicion[]): { p: Posicion; n: Record<Veredicto, number> }[] {
  return posiciones
    .filter((p) => p.candidatos.length)
    .map((p) => {
      const n: Record<Veredicto, number> = { Consistente: 0, Revisar: 0, "Alto riesgo": 0, sin: 0 };
      for (const c of p.candidatos) n[c.resultado?.veredicto ?? "sin"]++;
      return { p, n };
    });
}

export const NOMBRE_HALLAZGO: Partial<Record<string, string>> = {
  EMPRESA_NO_ENCONTRADA: "Company not found",
  ETAPA_NO_EN_HISTORIAL: "Job not in their history",
  TITULO_INFLADO: "Inflated job title",
  FECHAS_DISTINTAS: "Dates don't match",
  SIGUE_ACTUAL_FALSO: "Says still there, but left",
  SOLAPAMIENTO: "Overlapping jobs",
  FECHAS_IMPOSIBLES: "Impossible dates",
  HUECO: "Unexplained gap",
  ANOS_INFLADOS: "Years of experience inflated",
  SALTO_SENIORITY: "Sudden seniority jump",
  ETAPA_OMITIDA: "Job left out of the CV",
  SIN_FECHAS: "Job without dates",
};

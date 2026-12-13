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

export interface Aviso {
  id: string;
  en: string;
  tipo: "trabajo" | "candidato" | "comprobado" | "mensaje" | "respuesta";
  texto: string;
  href: string;
}

/** What happened lately, newest first. */
export function notificaciones(posiciones: Posicion[], filas: FilaCandidato[], max = 8): Aviso[] {
  const lista: Aviso[] = [];
  for (const p of posiciones)
    if (p.creada) lista.push({ id: `p-${p.id}`, en: p.creada, tipo: "trabajo", texto: `New job: ${p.titulo}`, href: `/positions/${p.id}` });
  for (const f of filas) {
    const { c, p } = f;
    if (c.creado) lista.push({ id: `c-${p.id}-${c.id}`, en: c.creado, tipo: "candidato", texto: `${c.nombre} applied for ${p.titulo}`, href: perfil(f) });
    if (c.comprobado && c.resultado)
      lista.push({
        id: `k-${p.id}-${c.id}`,
        en: c.comprobado,
        tipo: "comprobado",
        texto: `${c.nombre}'s CV checked: ${c.resultado.veredicto === "Alto riesgo" ? "high risk" : c.resultado.veredicto === "Revisar" ? "needs review" : "clear"}`,
        href: perfil(f),
      });
    for (const r of c.referentes ?? []) {
      lista.push({ id: `m-${p.id}-${c.id}-${r.id}`, en: r.enviado, tipo: "mensaje", texto: `Asked ${r.referente.nombre} about ${c.nombre}`, href: perfil(f) });
      if (r.respuesta)
        lista.push({ id: `r-${p.id}-${c.id}-${r.id}`, en: r.respuesta.en, tipo: "respuesta", texto: `${r.referente.nombre} replied about ${c.nombre}`, href: perfil(f) });
    }
  }
  return lista
    .filter((a) => !Number.isNaN(Date.parse(a.en)))
    .sort((a, b) => Date.parse(b.en) - Date.parse(a.en))
    .slice(0, max);
}

const formato = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
export const cuando = (iso: string) => formato.format(new Date(iso));

// —— figures for the charts ——

export type EstadoLinea = "confirmada" | "corroborable" | "no_verificable" | "contradicha";

/** Every CV line (job stage) checked, by what the network says about it. */
export function lineas(filas: FilaCandidato[]): Record<EstadoLinea, number> {
  const n: Record<EstadoLinea, number> = { confirmada: 0, corroborable: 0, no_verificable: 0, contradicha: 0 };
  for (const f of filas) for (const e of f.c.resultado?.etapas ?? []) n[e.estado]++;
  return n;
}

/** Employers the check found in the network's company registry. */
export const empresasVerificadas = (filas: FilaCandidato[]) =>
  filas.reduce((a, f) => a + (f.c.resultado?.hallazgos.filter((h) => h.codigo === "EMPRESA_VERIFICADA").length ?? 0), 0);

/** From the CV arriving to a referee answering. Each step counts candidates. */
export function embudo(filas: FilaCandidato[]): { texto: string; valor: number }[] {
  const comprobados = filas.filter((f) => f.c.resultado);
  return [
    { texto: "CVs received", valor: filas.length },
    { texto: "Checked against the network", valor: comprobados.length },
    { texto: "Someone can confirm them", valor: comprobados.filter((f) => f.c.resultado!.referentes.length > 0).length },
    { texto: "Gave consent to contact", valor: filas.filter((f) => f.c.autorizacion === "si").length },
    { texto: "Referees contacted", valor: filas.filter((f) => (f.c.referentes?.length ?? 0) > 0).length },
    { texto: "Referees replied", valor: filas.filter((f) => f.c.referentes?.some((r) => r.estado === "respondido")).length },
  ];
}

export type Veredicto = "Consistente" | "Revisar" | "Alto riesgo" | "sin";

/** Each job's candidates by verdict. */
export function veredictosPorTrabajo(posiciones: Posicion[]): { p: Posicion; n: Record<Veredicto, number> }[] {
  // Jobs with no applicants yet are kept: their widget says so, and Home must not look empty.
  return posiciones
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

/** What the checks flagged (warnings and alerts), most frequent first. */
export function hallazgos(filas: FilaCandidato[]): { texto: string; valor: number; alertas: number }[] {
  const n = new Map<string, { valor: number; alertas: number }>();
  for (const f of filas)
    for (const h of f.c.resultado?.hallazgos ?? []) {
      if (h.nivel !== "aviso" && h.nivel !== "alerta") continue;
      const x = n.get(h.codigo) ?? { valor: 0, alertas: 0 };
      x.valor++;
      if (h.nivel === "alerta") x.alertas++;
      n.set(h.codigo, x);
    }
  return [...n.entries()]
    .map(([codigo, x]) => ({ texto: NOMBRE_HALLAZGO[codigo] ?? codigo, ...x }))
    .sort((a, b) => b.valor - a.valor || b.alertas - a.alertas);
}

export type Alcance = "directa" | "dos_saltos" | "sin_camino" | "nadie";

/** For each checked candidate, the warmest way to reach someone who can confirm their CV. */
export function alcance(filas: FilaCandidato[]): Record<Alcance, number> {
  const n: Record<Alcance, number> = { directa: 0, dos_saltos: 0, sin_camino: 0, nadie: 0 };
  for (const f of filas) {
    if (!f.c.resultado) continue;
    const vias = f.c.resultado.referentes.map((r) => r.via);
    n[vias.includes("directa") ? "directa" : vias.includes("dos_saltos") ? "dos_saltos" : vias.length ? "sin_camino" : "nadie"]++;
  }
  return n;
}

export type EstadoCobertura = "confirmado" | "por_confirmar" | "en_duda" | "sin_respaldo";

/** Each job's requirements across its checked CVs: how many the network confirms, and the rest by state. */
export function requisitosPorTrabajo(posiciones: Posicion[], filas: FilaCandidato[]) {
  return posiciones
    .map((p) => {
      const n: Record<EstadoCobertura, number> = { confirmado: 0, por_confirmar: 0, en_duda: 0, sin_respaldo: 0 };
      for (const f of filas) if (f.p.id === p.id && f.c.resultado) for (const x of f.prioridad.coberturas) n[x.estado]++;
      const total = n.confirmado + n.por_confirmar + n.en_duda + n.sin_respaldo;
      return { p, n, total };
    })
    .filter((x) => x.total);
}

export interface Celda {
  estado: EstadoLinea | "sin_comprobar";
  empresa: string;
  puesto: string;
  periodo: string;
}

const ym = (s: string | null | undefined) => (s ? s.replace(/^(\d{4})-(\d{2})$/, "$2/$1") : null);

/** Each candidate's CV, job by job from oldest to newest, with what the network says about each one. */
export function matriz(filas: FilaCandidato[]): { f: FilaCandidato; celdas: Celda[] }[] {
  return filas.map((f) => {
    const exp = f.c.claims?.experiencias ?? [];
    const estados = new Map((f.c.resultado?.etapas ?? []).map((e) => [e.etapa, e.estado]));
    const celdas = exp
      .map((e, i) => ({
        orden: e.inicio || "9999",
        estado: (f.c.resultado ? (estados.get(i) ?? "no_verificable") : "sin_comprobar") as Celda["estado"],
        empresa: e.empresa,
        puesto: e.puesto,
        periodo: `${ym(e.inicio) ?? "?"} – ${ym(e.fin) ?? "now"}`,
      }))
      .sort((a, b) => a.orden.localeCompare(b.orden))
      .map((c): Celda => ({ estado: c.estado, empresa: c.empresa, puesto: c.puesto, periodo: c.periodo }));
    return { f, celdas };
  });
}

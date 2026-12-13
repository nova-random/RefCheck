"use client";
// The script the landing's flow animation plays: one timeline of beats and one snapshot per moment.
// A job goes out, CVs arrive, one is opened (work, education, languages). Its claims fall through the
// RefCheck database, then RefCheck agents, which ask an official register (the Spanish Ministry of
// Education for a degree, the exam board for a language certificate). The one claim neither settles goes
// to a reference the database knows, who is called. The CV closes with one verdict while the others got
// theirs meanwhile. Then the next job. All names are fictional; the page says so.
import { useEffect, useState } from "react";
import type { Tono } from "@/components/ui";
import { useMovimiento } from "@/app/login/movimiento";

/** "agentes": RefCheck agents (drawn with the Claude icon). */
export type Via = "db" | "agentes" | "ref";
export type Veredicto = "Accept" | "Reject";
export const SECCIONES = ["Work", "Education", "Languages"] as const;
export type Seccion = (typeof SECCIONES)[number];

interface Registro {
  nombre: string;
  detalle: string;
}
interface Linea {
  seccion: Seccion;
  texto: string;
  fechas: string;
  /** Unset: a line nothing needs to check ("Spanish, native"). */
  tono?: "ok" | "riesgo";
  /** What settled it, in one line. */
  nota?: string;
  /** The register the agents ask about this line. */
  registro?: Registro;
}
export interface Trabajo {
  titulo: string;
  lugar: string;
  /** The CVs checked in parallel, around the one we watch. */
  otros: { archivo: string; veredicto: Veredicto }[];
  archivo: string;
  nombre: string;
  puesto: string;
  lineas: Linea[];
  /**
   * The order the lines are checked in, by index: three settled by the database, two by the agents and
   * a register, and last the one only a reference settles.
   */
  orden: [number, number, number, number, number, number];
  referente: { nombre: string; relacion: string; pregunta: string; respuesta: string; hallazgo: string };
  veredicto: Veredicto;
  motivo: string;
}

const MINISTERIO: Registro = { nombre: "Spanish Ministry of Education", detalle: "Register of university degree holders" };

export const TRABAJOS: Trabajo[] = [
  {
    titulo: "Senior backend engineer",
    lugar: "Madrid · hybrid",
    otros: [
      { archivo: "ana_p.pdf", veredicto: "Accept" },
      { archivo: "jorge_v.pdf", veredicto: "Reject" },
      { archivo: "irene_s_cv.pdf", veredicto: "Accept" },
    ],
    archivo: "marta_l_cv.pdf",
    nombre: "Marta L.",
    puesto: "Senior backend engineer",
    lineas: [
      { seccion: "Work", texto: "Senior backend engineer, Cimenta Global", fechas: "2021–2026", tono: "ok", nota: "Employer record matches" },
      { seccion: "Work", texto: "Tech lead, Motoria", fechas: "2026", tono: "riesgo", nota: "Motoria has no record of her" },
      {
        seccion: "Work",
        texto: "Managed a team of six engineers",
        fechas: "2023–2026",
        tono: "ok",
        nota: "Confirmed by Lucía M. on a call",
        registro: { nombre: "Public profiles", detalle: "Cimenta's site and professional networks" },
      },
      { seccion: "Education", texto: "BSc in computer engineering, Universidad de Sevilla", fechas: "2014–2018", tono: "ok", nota: "In the ministry's register", registro: MINISTERIO },
      { seccion: "Education", texto: "MSc in data engineering, Universidad Politécnica de Madrid", fechas: "2019–2020", tono: "ok", nota: "Confirmed in an earlier RefCheck check" },
      {
        seccion: "Languages",
        texto: "English C1, TOEFL iBT score 105",
        fechas: "2024",
        tono: "riesgo",
        nota: "No TOEFL score under that number",
        registro: { nombre: "ETS TOEFL", detalle: "Score verification" },
      },
      { seccion: "Languages", texto: "Spanish, native", fechas: "" },
    ],
    orden: [0, 1, 4, 3, 5, 2],
    referente: {
      nombre: "Lucía M.",
      relacion: "Worked with Marta at Cimenta Global, 2021–2025",
      pregunta: "Did Marta manage people at Cimenta?",
      respuesta: "Yes, the six engineers on payments. From early 2023.",
      hallazgo: "Team of six, from 2023, as the CV says",
    },
    veredicto: "Reject",
    motivo: "2 of 6 claims don't hold up",
  },
  {
    titulo: "Product designer",
    lugar: "Barcelona · remote",
    otros: [
      { archivo: "pablo_g.pdf", veredicto: "Reject" },
      { archivo: "nuria_cv.pdf", veredicto: "Accept" },
      { archivo: "sofia_r.pdf", veredicto: "Accept" },
    ],
    archivo: "daniel_r_cv.pdf",
    nombre: "Daniel R.",
    puesto: "Senior product designer",
    lineas: [
      { seccion: "Work", texto: "Senior product designer, Brava Retail", fechas: "2022–2026", tono: "ok", nota: "Employer record matches" },
      { seccion: "Work", texto: "Product designer, Lumio", fechas: "2019–2022", tono: "ok", nota: "Employer record matches" },
      {
        seccion: "Work",
        texto: "Led the Lumio design system",
        fechas: "2020–2022",
        tono: "ok",
        nota: "Confirmed by Pere A. on a call",
        registro: { nombre: "Public profiles", detalle: "Lumio's site and professional networks" },
      },
      { seccion: "Education", texto: "BA in design, Universitat de Barcelona", fechas: "2014–2018", tono: "ok", nota: "In the ministry's register", registro: MINISTERIO },
      { seccion: "Education", texto: "Master in UX design, Elisava", fechas: "2018–2019", tono: "ok", nota: "Confirmed in an earlier RefCheck check" },
      {
        seccion: "Languages",
        texto: "English C1, Cambridge Advanced",
        fechas: "2021",
        tono: "riesgo",
        nota: "The result on record is B2, not C1",
        registro: { nombre: "Cambridge English", detalle: "Results verification" },
      },
      { seccion: "Languages", texto: "Catalan and Spanish, native", fechas: "" },
    ],
    orden: [0, 1, 4, 3, 5, 2],
    referente: {
      nombre: "Pere A.",
      relacion: "Worked with Daniel at Lumio, 2019–2022",
      pregunta: "Who led the design system at Lumio?",
      respuesta: "Daniel did. He set it up and ran it until he left.",
      hallazgo: "He led it, as the CV says",
    },
    veredicto: "Accept",
    motivo: "5 of 6 claims hold up. English is B2, not C1",
  },
];

export const PASOS = [
  { id: "anuncio", ms: 1400 },
  { id: "llegan", ms: 1800 },
  { id: "elige", ms: 800 },
  { id: "abre", ms: 1000 },
  { id: "db0", ms: 1000 },
  { id: "db1", ms: 1000 },
  { id: "db2", ms: 1100 },
  { id: "ag3", ms: 2600 },
  { id: "ag4", ms: 2600 },
  { id: "nada5", ms: 3000 },
  { id: "busca", ms: 1600 },
  { id: "llama", ms: 1300 },
  { id: "charla", ms: 3000 },
  { id: "analiza", ms: 1500 },
  { id: "confirma", ms: 1100 },
  { id: "cierra", ms: 900 },
  { id: "sello", ms: 2600 },
] as const;
export type PasoId = (typeof PASOS)[number]["id"];
const IDX = Object.fromEntries(PASOS.map((p, i) => [p.id, i])) as Record<PasoId, number>;
const INICIO: PasoId[] = ["db0", "db1", "db2", "ag3", "ag4", "nada5"];

/** Where a check stands at one source: being asked, nothing there, or an answer. */
export type Intento = "pregunta" | "no" | "ok" | "riesgo";
export interface EstadoLinea {
  /** "libre": nothing to check on this line. */
  fase: "libre" | "espera" | "activa" | "hecha";
  /** Who is working on it now. */
  via: Via | null;
  intentos: Partial<Record<Via, Intento>>;
  /** The register the agents asked, and its answer. */
  registro?: Intento;
  tono: Tono | null;
  nota: string;
}
export interface Vista {
  paso: PasoId;
  cola: { archivo: string; llegado: boolean; elegido: boolean; fuera: boolean; veredicto: Veredicto | null }[];
  abierto: boolean;
  cerrado: boolean;
  lineas: EstadoLinea[];
  /** The line being worked on, or -1. */
  activa: number;
  /** The line whose check this beat is, settled or not, or -1: the register stays up with its answer. */
  enCurso: number;
  ref: {
    visible: boolean;
    fase: "busca" | "llama" | "charla" | "analiza" | "hecho" | null;
    encontrado: boolean;
    mensajes: 0 | 1 | 2;
    hallazgo: boolean;
  };
  sello: Veredicto | null;
}

const BUSCA = "Looking it up in the RefCheck database";
const AGENTES = "No record. RefCheck agents take it";

function estadoLinea(t: Trabajo, li: number, i: number, f: number): EstadoLinea {
  const l = t.lineas[li];
  const pos = t.orden.indexOf(li);
  if (pos < 0) return { fase: "libre", via: null, intentos: {}, tono: null, nota: "" };
  const s = IDX[INICIO[pos]];
  if (i < s) return { fase: "espera", via: null, intentos: {}, tono: null, nota: "" };
  const tono = l.tono ?? "ok";
  const activa = (via: Via | null, intentos: EstadoLinea["intentos"], nota: string, registro?: Intento): EstadoLinea => ({
    fase: "activa", via, intentos, registro, tono: via ? "pendiente" : "ninguno", nota,
  });

  if (pos <= 2) {
    if (i === s && f < 0.55) return activa("db", { db: "pregunta" }, BUSCA);
    return { fase: "hecha", via: null, intentos: { db: tono }, tono, nota: l.nota ?? "" };
  }
  const reg = l.registro?.nombre ?? "";
  if (pos <= 4) {
    if (i === s && f < 0.22) return activa("db", { db: "pregunta" }, BUSCA);
    if (i === s && f < 0.4) return activa("agentes", { db: "no", agentes: "pregunta" }, AGENTES);
    if (i === s && f < 0.75) return activa("agentes", { db: "no", agentes: "pregunta" }, `Asking ${reg}`, "pregunta");
    return { fase: "hecha", via: null, intentos: { db: "no", agentes: tono }, registro: tono, tono, nota: l.nota ?? "" };
  }
  // The claim no record settles.
  if (i === s && f < 0.18) return activa("db", { db: "pregunta" }, BUSCA);
  if (i === s && f < 0.32) return activa("agentes", { db: "no", agentes: "pregunta" }, AGENTES);
  if (i === s && f < 0.6) return activa("agentes", { db: "no", agentes: "pregunta" }, `Asking ${reg}`, "pregunta");
  if (i === s) return activa(null, { db: "no", agentes: "no" }, "RefCheck agents can't confirm it either", "no");
  if (i < IDX.confirma) return activa("ref", { db: "no", agentes: "no", ref: "pregunta" }, "Only someone who was there can say");
  return { fase: "hecha", via: null, intentos: { db: "no", agentes: "no", ref: tono }, tono, nota: l.nota ?? "" };
}

// When each of the other CVs gets its verdict: while ours is still being read.
const SELLO_OTROS: PasoId[] = ["db2", "ag4", "charla"];

export function vista(t: Trabajo, i: number, f: number): Vista {
  const paso = PASOS[i].id;
  const lineas = t.lineas.map((_, li) => estadoLinea(t, li, i, f));
  const activa = lineas.findIndex((l) => l.fase === "activa");
  const nombres = [t.otros[0], { archivo: t.archivo, veredicto: t.veredicto }, t.otros[1], t.otros[2]];
  const cola = nombres.map((a, k) => {
    const elegido = k === 1;
    const llegado = i > IDX.llegan || (i === IDX.llegan && f > k * 0.2);
    const sellado = elegido ? i >= IDX.sello : i > IDX[SELLO_OTROS[k === 0 ? 0 : k - 1]];
    return { archivo: a.archivo, llegado, elegido, fuera: elegido && i >= IDX.elige && i < IDX.sello, veredicto: sellado ? a.veredicto : null };
  });
  const enRef = i >= IDX.busca && i <= IDX.confirma;
  const refFase = !enRef ? null : paso === "busca" ? "busca" : paso === "llama" ? "llama" : paso === "charla" ? "charla" : paso === "analiza" ? "analiza" : "hecho";
  return {
    paso,
    cola,
    abierto: i >= IDX.abre && i < IDX.cierra,
    cerrado: i >= IDX.cierra,
    lineas,
    activa,
    enCurso: INICIO.includes(paso) ? t.orden[INICIO.indexOf(paso)] : -1,
    ref: {
      visible: enRef,
      fase: refFase,
      encontrado: enRef && (paso !== "busca" || f > 0.5),
      mensajes: i > IDX.charla ? 2 : paso === "charla" ? (f > 0.45 ? 2 : f > 0.08 ? 1 : 0) : 0,
      hallazgo: i > IDX.analiza || (paso === "analiza" && f > 0.5),
    },
    sello: i >= IDX.sello ? t.veredicto : null,
  };
}

const TICK = 100;

/** Plays the script. Paused by the visitor, while the tab is hidden; reduced motion shows the finished CV. */
export function useGuion() {
  const [s, set] = useState({ i: 0, t: 0, ciclo: 0 });
  const [pausa, setPausa] = useState(false);
  const { quieto, oculta } = useMovimiento();

  useEffect(() => {
    if (pausa || quieto || oculta) return;
    const id = setInterval(
      () =>
        set((p) => {
          let { i, t, ciclo } = p;
          t += TICK;
          if (t >= PASOS[i].ms) {
            t = 0;
            i += 1;
            if (i >= PASOS.length) {
              i = 0;
              ciclo += 1;
            }
          }
          return { i, t, ciclo };
        }),
      TICK,
    );
    return () => clearInterval(id);
  }, [pausa, quieto, oculta]);

  const trabajo = TRABAJOS[s.ciclo % TRABAJOS.length];
  const i = quieto ? IDX.sello : s.i;
  const f = quieto ? 1 : s.t / PASOS[i].ms;
  return { v: vista(trabajo, i, f), trabajo, pausa, setPausa, quieto };
}

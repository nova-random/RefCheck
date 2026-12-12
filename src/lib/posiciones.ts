// Shapes for open positions and their candidates. Shared by the API routes and the browser store.
import type { CvClaims, MentiraInyectada, ResultadoCheck } from "./types";

/** Something the position asks for that a CV can back (or not) with its job history. */
export interface Requisito {
  id: string;
  texto: string;
  /** Lowercase words or short phrases that show up in a job title or description that backs it. */
  palabras: string[];
  anos_minimos: number | null;
  /** Critical requirements decide what gets validated first. */
  critico: boolean;
}

export type FuentePosicion =
  | "personio"
  | "greenhouse"
  | "lever"
  | "ashby"
  | "workable"
  | "smartrecruiters"
  | "recruitee"
  | "documento"
  | "enlace"
  | "manual"
  | "ejemplo";

export const NOMBRE_FUENTE: Record<FuentePosicion, string> = {
  personio: "Personio",
  greenhouse: "Greenhouse",
  lever: "Lever",
  ashby: "Ashby",
  workable: "Workable",
  smartrecruiters: "SmartRecruiters",
  recruitee: "Recruitee",
  documento: "un documento",
  enlace: "un enlace",
  manual: "a mano",
  ejemplo: "datos de ejemplo",
};

export interface CandidatoPos {
  id: string;
  nombre: string;
  titular: string | null;
  ciudad: string | null;
  /** Dataset person this CV belongs to, when known (demo CVs). */
  personaId: string | null;
  fuente: "pdf" | "texto" | "ejemplo";
  fichero: string | null;
  estado: "pendiente" | "comprobando" | "listo" | "error";
  error: string | null;
  claims: CvClaims | null;
  resultado: ResultadoCheck | null;
  /** Raw text, kept only until the CV is checked. */
  texto: string | null;
  /** Injected lies of a demo CV, to show what the check catches. */
  mentiras: MentiraInyectada[] | null;
  /** Consent to contact the people who can confirm the CV. */
  autorizacion: "no" | "pedida" | "si";
  creado: string;
}

export interface Posicion {
  id: string;
  titulo: string;
  departamento: string | null;
  ubicacion: string | null;
  fuente: FuentePosicion;
  url: string | null;
  descripcion: string;
  requisitos: Requisito[];
  requisitosEstado: "listo" | "leyendo" | "sin_leer" | "error";
  /** Names of the documents the requirements were read from. */
  documentos: string[];
  candidatos: CandidatoPos[];
  creada: string;
}

/** A job posting as an ATS or a job page publishes it, before it becomes a position. */
export interface OfertaImportada {
  externalId: string;
  titulo: string;
  departamento: string | null;
  ubicacion: string | null;
  descripcion: string;
  url: string | null;
}

/** What Claude reads out of a job posting or a hiring document. */
export interface OfertaLeida {
  titulo: string;
  departamento: string | null;
  ubicacion: string | null;
  resumen: string;
  requisitos: Omit<Requisito, "id">[];
}

export const nuevoId = () => Math.random().toString(36).slice(2, 10);

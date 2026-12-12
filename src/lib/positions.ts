// Shapes for open positions and their candidates. Shared by the API routes and the browser store.
import type { EstadoAgente, EstadoEmails } from "./agente";
import type { CheckVerificado } from "./evaluar";
import type { ContactoRef } from "./referentes";
import type { Revision } from "./revision";
import type { Antecedentes, CvClaims, MentiraInyectada, ResultadoCheck } from "./types";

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
  | "infojobs"
  | "linkedin"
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
  infojobs: "InfoJobs",
  linkedin: "LinkedIn",
  documento: "a document",
  enlace: "a link",
  manual: "manual entry",
  ejemplo: "sample data",
};

export interface CandidatoPos {
  id: string;
  nombre: string;
  titular: string | null;
  ciudad: string | null;
  /** Dataset person this CV belongs to, when known (demo CVs). */
  personaId: string | null;
  fuente: "pdf" | "texto" | "ejemplo" | "ats";
  fichero: string | null;
  /** Hash of the uploaded document, so the same file or text isn't added twice (lib/dedup.ts). */
  huella?: string | null;
  /** Where an applicant pulled from an ATS came from, and whether it came from a simulated connector. */
  origen?: { plataforma: string; externalId: string; simulado: boolean } | null;
  estado: "pendiente" | "comprobando" | "listo" | "error";
  error: string | null;
  claims: CvClaims | null;
  resultado: ResultadoCheck | null;
  /** Raw text, kept only until the CV is checked. */
  texto: string | null;
  /** Injected lies of a demo CV, to show what the check catches. */
  mentiras: MentiraInyectada[] | null;
  /** Education, certifications, languages and public footprint; added by the API when it returns the candidate. */
  antecedentes?: Antecedentes | null;
  /** Consent to contact the people who can confirm the CV. */
  autorizacion: "no" | "pedida" | "si";
  /** Reference check: the messages to ex-colleagues and their replies (lib/referentes.ts). */
  referentes?: ContactoRef[] | null;
  /** The verification agent's run on the claims the data couldn't settle (lib/agente.ts). */
  agente?: EstadoAgente | null;
  /** The email lookup for the referees the recruiter approved (lib/agente.ts, contacts agent). */
  emails?: EstadoEmails | null;
  /**
   * What the profile screen got from Claude (HR-records check, embellishment review), saved so opening the
   * profile again doesn't ask again. Each one holds while its key still matches (lib/perfil-verificado.ts).
   */
  memo?: {
    evaluados?: { clave: string; checks: CheckVerificado[] };
    revision?: { clave: string; r: Revision };
  } | null;
  creado: string;
  /** When the CV was last checked. */
  comprobado?: string;
  /** Applied from their own candidate account (/me): how each job on their CV compared with their work-life report. */
  autocomprobado?: Autocomprobado | null;
}

/** What the recruiter sees about an applicant who checked their own CV (lib/candidate-cv.ts). */
export interface Autocomprobado {
  /** Whether they added their Social Security work-life report. */
  vidaLaboral: boolean;
  lineas: {
    titulo: string;
    empresa: string;
    /** Dates as the CV gives them. */
    cv: string;
    /** Dates as the work-life report gives them; null if the job isn't on it. */
    registro: string | null;
    estado: "verificada" | "matizada" | "pendiente";
  }[];
  /** When they checked it. */
  en: string;
}

export interface Posicion {
  id: string;
  titulo: string;
  departamento: string | null;
  ubicacion: string | null;
  fuente: FuentePosicion;
  /** Every platform where this posting is published, when imported from several. */
  publicadaEn?: Publicacion[];
  url: string | null;
  descripcion: string;
  requisitos: Requisito[];
  /** What to validate first in this position's CVs and why, read by Claude from its documents. */
  enfoque?: string | null;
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

/** One posting as found on one or more job platforms (the same offer is often on several). */
export interface OfertaAgrupada extends OfertaImportada {
  publicadaEn: Publicacion[];
}

export interface Publicacion {
  plataforma: FuentePosicion;
  url: string | null;
  /** True when it comes from a simulated connector (no key or no partner access). */
  simulado: boolean;
}

/** What Claude reads out of a job posting or a hiring document. */
export interface OfertaLeida {
  titulo: string;
  departamento: string | null;
  ubicacion: string | null;
  resumen: string;
  enfoque?: string | null;
  requisitos: Omit<Requisito, "id">[];
}

export const nuevoId = () => Math.random().toString(36).slice(2, 10);

/** "Personio · LinkedIn" for imported positions, null for the rest. */
export function dondePublicada(p: Pick<Posicion, "fuente" | "publicadaEn">): string | null {
  if (p.publicadaEn?.length) return p.publicadaEn.map((x) => NOMBRE_FUENTE[x.plataforma]).join(" · ");
  if (["ejemplo", "manual", "documento", "enlace"].includes(p.fuente)) return null;
  return NOMBRE_FUENTE[p.fuente];
}

// —— what is made up ——
// Shown with a "Simulated" mark wherever it appears, so nobody takes it for real data.

/** Why a position is simulated, or null if it is real. */
export function posicionSimulada(p: Pick<Posicion, "fuente" | "publicadaEn">): string | null {
  if (p.fuente === "ejemplo") return "Sample position made up for the demo.";
  const en = p.publicadaEn ?? [];
  if (en.length && en.every((x) => x.simulado))
    return `Simulated posting: ${en.map((x) => x.plataforma).join(", ")} can't be read without a key or partner access, so it mirrors your other postings.`;
  return null;
}

/** Why a candidate is simulated, or null if it is a real CV. */
export function candidatoSimulado(c: Pick<CandidatoPos, "fuente" | "origen">): string | null {
  if (c.fuente === "ejemplo") return "Sample CV of a made-up person from Nova's synthetic network.";
  if (c.origen?.simulado) return `Simulated applicant: ${c.origen.plataforma} can't be read without a key, so it was made up from the network.`;
  return null;
}

// The candidate's own area and the witness conversation: demo data for one person of the dataset.
// Everything is derived from data/ (the CV in data/cvs/verdad.json, the employers' records, the work history
// and the relations), so the three screens tell the same story.
//
// SUPABASE: this file is the only place both screens get their data from. `areaDelCandidato` and
// `conversacionDe` are already async: swap their bodies for queries (the candidate's own lines, contacts and
// matching offers; the conversation behind a witness token) and keep the shapes. Nothing else changes.
import { readFileSync } from "node:fs";
import path from "node:path";
import { buscarEmpresa, enIngles, historialPorEmpresa, historialPorPersona, normalizar, personaPorId, vecinos } from "./data";
import { registroDe } from "./registros";
import { posicionesEjemplo } from "./seed";
import type { Requisito } from "./positions";
import type { CvClaims } from "./types";

export const CANDIDATO_DEMO = "R010";
export type EstadoLinea = "verificada" | "matizada" | "desmentida" | "pendiente";

export interface LineaCv {
  id: string;
  tipo: "experiencia" | "formacion";
  titulo: string;
  detalle: string;
  estado: EstadoLinea;
  /** Handwritten note: who says so, or what is missing. */
  nota: string;
  /** Company of the line, for matching contacts. */
  empresa: string | null;
  /** What the candidate could do about it, when the line comes from their own upload (lib/cv-review.ts). */
  sugerencia?: string | null;
}
export interface Contacto {
  id: string;
  nombre: string;
  /** Why this person can vouch: where and when you coincided. */
  motivo: string;
  relacion: string | null;
  linea: string; // LineaCv.id
  estado: "sugerido" | "invitado" | "respondio";
}
export interface Oferta {
  id: string;
  titulo: string;
  empresa: string;
  lugar: string;
  departamento: string;
  /** Days since it was published. */
  hace: number;
  descripcion: string;
  requisitos: { texto: string; critico: boolean; cobertura: "confirmado" | "sin_confirmar" | "falta" }[];
  /** 0-100: how much of what the job asks for is backed by confirmed lines (critical requirements count double). */
  verificacion: number;
  /** A rule-based estimate of the candidate's chances, not a prediction learned from past hires. */
  opciones: "altas" | "medias" | "bajas";
  /** One line saying why. */
  porque: string;
}

/** Verified share of what the job asks for, and the chances that follow from it. */
function encaje(requisitos: Oferta["requisitos"]): Pick<Oferta, "verificacion" | "opciones" | "porque"> {
  const peso = (r: Oferta["requisitos"][number]) => (r.critico ? 2 : 1);
  const total = requisitos.reduce((n, r) => n + peso(r), 0) || 1;
  const suma = (c: Oferta["requisitos"][number]["cobertura"][]) => requisitos.filter((r) => c.includes(r.cobertura)).reduce((n, r) => n + peso(r), 0) / total;
  const verificado = suma(["confirmado"]);
  const cubierto = suma(["confirmado", "sin_confirmar"]);
  const criticos = requisitos.filter((r) => r.critico);
  const faltan = criticos.filter((r) => r.cobertura === "falta").length;
  const sinConfirmar = requisitos.filter((r) => r.cobertura === "sin_confirmar").length;
  const nota = 0.6 * verificado + 0.4 * cubierto;
  const opciones: Oferta["opciones"] = faltan ? "bajas" : nota >= 0.6 ? "altas" : nota >= 0.3 ? "medias" : "bajas";
  const porque = faltan
    ? criticos.length === 1
      ? "Its key requirement is not on your CV"
      : `${faltan} of its ${criticos.length} key requirements ${faltan === 1 ? "is" : "are"} not on your CV`
    : sinConfirmar
      ? `Confirm ${sinConfirmar} more ${sinConfirmar === 1 ? "line" : "lines"} and your chances go up`
      : verificado === 1
        ? "Everything it asks for is confirmed on your CV"
        : "Its key requirements are confirmed on your CV";
  return { verificacion: Math.round(verificado * 100), opciones, porque };
}
export interface AreaCandidato {
  nombre: string;
  titular: string;
  ciudad: string;
  lineas: LineaCv[];
  contactos: Contacto[];
  ofertas: Oferta[];
  /** The candidate's own upload (/me/verify), not a dataset person: applying is real, and the wording is theirs. */
  propio?: boolean;
  /** Offer ids already applied to. */
  aplicadas?: string[];
}

/** An open position, as the job board shows it. */
export interface PuestoAbierto {
  id: string;
  titulo: string;
  empresa: string;
  lugar: string;
  departamento: string;
  hace: number;
  descripcion: string;
  requisitos: Pick<Requisito, "texto" | "critico" | "palabras">[];
}

/** Each position's requirements set against the CV lines, best chances first. */
export function ofertasPara(lineas: LineaCv[], textoDe: (l: LineaCv) => string, puestos: PuestoAbierto[]): Oferta[] {
  return puestos
    .map((p) => {
      const requisitos = p.requisitos.map((r) => {
        const hits = lineas.filter((l) => l.tipo === "experiencia" && r.palabras.some((w) => textoDe(l).split(" ").includes(normalizar(w)) || (w.includes(" ") && textoDe(l).includes(normalizar(w)))));
        const cobertura: Oferta["requisitos"][number]["cobertura"] = hits.some((l) => l.estado === "verificada") ? "confirmado" : hits.length ? "sin_confirmar" : "falta";
        return { texto: r.texto, critico: r.critico, cobertura };
      });
      return { id: p.id, titulo: p.titulo, empresa: p.empresa, lugar: p.lugar, departamento: p.departamento, hace: p.hace, descripcion: p.descripcion, requisitos, ...encaje(requisitos) };
    })
    .sort((a, b) => ORDEN_OPCIONES[a.opciones] - ORDEN_OPCIONES[b.opciones] || b.verificacion - a.verificacion);
}

const MES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const mes = (ym: string | null) => (ym ? `${MES[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}` : "today");
const aMeses = (ym: string) => Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7));
const HOY = "2026-12";

function cvDe(personaId: string): CvClaims {
  const todos = JSON.parse(readFileSync(path.join(process.cwd(), "data", "cvs", "verdad.json"), "utf8")) as { persona_id: string; claims: CvClaims }[];
  const cv = todos.find((c) => c.persona_id === personaId);
  if (!cv) throw new Error(`No CV for ${personaId}`);
  return cv.claims;
}

/** People of the network who were at that company at the same time, the ones the candidate knows first. */
function coincidentes(personaId: string, empresaId: string, inicio: string, fin: string | null) {
  const a = aMeses(inicio);
  const b = aMeses(fin ?? HOY);
  return (historialPorEmpresa.get(empresaId) ?? [])
    .filter((e) => e.persona_id !== personaId)
    .map((e) => ({ e, meses: Math.min(b, aMeses(e.fin || HOY)) - Math.max(a, aMeses(e.inicio)) + 1, rel: vecinos.get(personaId)?.get(e.persona_id) ?? null }))
    .filter((x) => x.meses >= 3)
    .sort((x, y) => Number(Boolean(y.rel)) - Number(Boolean(x.rel)) || y.meses - x.meses);
}

// The dataset has no job openings: the offers are the app's example positions, published here under
// several companies of the dataset so the board reads as a marketplace. Replace with the real postings.
const ORDEN_OPCIONES = { altas: 0, medias: 1, bajas: 2 } as const;
const PUBLICAN = ["Derporis", "Indarta", "Nubeca", "Teselia", "Palteris"];

export async function areaDelCandidato(personaId = CANDIDATO_DEMO): Promise<AreaCandidato> {
  const persona = personaPorId.get(personaId)!;
  const cv = cvDe(personaId);
  const propias = historialPorPersona.get(personaId) ?? [];
  const contactos: Contacto[] = [];

  const lineas: LineaCv[] = cv.experiencias.map((x, i): LineaCv => {
    const id = `exp-${i}`;
    const empresa = buscarEmpresa(x.empresa);
    const detalle = `${x.empresa} · ${mes(x.inicio)} – ${mes(x.fin)}`;
    const base = { id, tipo: "experiencia" as const, titulo: x.puesto, detalle, empresa: x.empresa };
    const real = empresa ? propias.filter((e) => e.empresa_id === empresa.empresa_id).sort((p, q) => Math.abs(aMeses(p.inicio) - aMeses(x.inicio)) - Math.abs(aMeses(q.inicio) - aMeses(x.inicio)))[0] : undefined;
    const enRed = Boolean(empresa && registroDe(empresa.empresa_id));

    if (empresa) {
      coincidentes(personaId, empresa.empresa_id, x.inicio, x.fin)
        .slice(0, 2)
        .forEach(({ e, meses, rel }) => {
          if (contactos.some((c) => c.id === e.persona_id)) return;
          contactos.push({
            id: e.persona_id,
            nombre: personaPorId.get(e.persona_id)!.nombre_ficticio,
            motivo: `${e.puesto} at ${x.empresa}, ${meses} months at the same time as you`,
            relacion: rel ? `${enIngles(rel.tipo_relacion)} · ${enIngles(rel.cercania).toLowerCase()} tie` : null,
            linea: id,
            estado: "sugerido",
          });
        });
    }
    if (!enRed || !real) return { ...base, estado: "pendiente", nota: "No employer records in the network. Ask someone who was there." };
    if (real.puesto !== x.puesto) return { ...base, estado: "matizada", nota: `The employer's records say: ${real.puesto}` };
    const desfase = Math.abs(aMeses(real.inicio) - aMeses(x.inicio));
    if (desfase >= 3) return { ...base, estado: "matizada", nota: `The employer's records say you started in ${mes(real.inicio)}` };
    return { ...base, estado: "verificada", nota: "Confirmed by the employer's records" };
  });
  cv.formacion.forEach((f, i) => lineas.push({ id: `for-${i}`, tipo: "formacion", titulo: f, detalle: "Education", estado: "pendiente", nota: "No one has confirmed this yet", empresa: null }));

  // Offers: the example positions, with each requirement set against the CV lines.
  const texto = (l: LineaCv) => normalizar(`${l.titulo} ${cv.experiencias[Number(l.id.split("-")[1])]?.descripcion ?? ""}`);
  const ofertas = ofertasPara(
    lineas,
    texto,
    posicionesEjemplo().map((p, n) => ({ id: p.id, titulo: p.titulo, empresa: PUBLICAN[n % PUBLICAN.length], lugar: p.ubicacion ?? "", departamento: p.departamento ?? "", hace: 1 + ((n * 3) % 9), descripcion: p.descripcion, requisitos: p.requisitos })),
  );

  return { nombre: persona.nombre_ficticio, titular: cv.titular ?? persona.rol_actual, ciudad: cv.ciudad ?? persona.ciudad, lineas, contactos: contactos.slice(0, 5), ofertas };
}

// ---------- the witness conversation ----------
export interface Conversacion {
  testigo: string;
  candidato: string;
  empresa: string;
  /** The CV line the witness is asked about. */
  puesto: string;
  fechas: string;
  /** When the two of them coincided, as the network knows it. */
  coincidencia: string;
  /**
   * A real reference check (lib/testigo.ts): the questions the recruiter approved for this referee. Without
   * them it is the demo conversation, with its fixed script, and nothing is saved.
   */
  preguntas?: string[];
  /**
   * What the CV claims and has to be verified, one line per claim. For the agent only: it decides its own
   * questions from them and never reads them out to the witness.
   */
  afirmaciones?: string[];
  /** Whether the candidate gave consent to contact referees; only then is the witness told they agreed. */
  consentimiento?: boolean;
  /** The referee's language when we know it (from their Nova profile): the call starts in it. */
  idioma?: string | null;
  /** The referee already answered through this link. */
  respondida?: boolean;
}

/** The conversation behind an e-mail link. Any token opens the demo one until the back end issues real tokens. */
export async function conversacionDe(token: string): Promise<Conversacion> {
  void token;
  const area = await areaDelCandidato();
  const contacto = area.contactos[0];
  const linea = area.lineas.find((l) => l.id === contacto.linea)!;
  return {
    testigo: contacto.nombre,
    candidato: area.nombre,
    empresa: linea.empresa!,
    puesto: linea.titulo,
    fechas: linea.detalle.split(" · ")[1],
    coincidencia: contacto.motivo,
    consentimiento: true,
  };
}

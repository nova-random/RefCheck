// Example positions for the demo: Derporis (a software scale-up in the dataset) hiring, with candidates
// taken from the network and checked by the real engine. The dataset has no job openings: the positions
// and their requirements are made up, the candidates' histories and results are not.
import { readFileSync } from "node:fs";
import path from "node:path";
import { verificar } from "./checks";
import { construirCv } from "./demo";
import type { CandidatoPos, Posicion, Requisito } from "./positions";
import type { CvClaims, MentiraInyectada } from "./types";

const CREADA = "2026-12-10T09:00:00.000Z";

let n = 0;
const req = (texto: string, palabras: string[], anos_minimos: number | null, critico: boolean): Requisito => ({
  id: `req${++n}`,
  texto,
  palabras,
  anos_minimos,
  critico,
});

interface Plantilla {
  id: string;
  titulo: string;
  departamento: string;
  ubicacion: string;
  descripcion: string;
  requisitos: Requisito[];
  enfoque: string;
  /**
   * Persona ids; a trailing "!" injects the demo lies, a trailing "?" leaves the CV unchecked. "cv:<id>" is one of
   * the sample CVs of data/cvs/verdad.json (the PDFs in data/cvs/demo), as it was written.
   */
  candidatos: string[];
}

const PLANTILLAS: Plantilla[] = [
  {
    id: "backend",
    titulo: "Backend developer",
    departamento: "Engineering",
    ubicacion: "Madrid",
    descripcion:
      "We are looking for someone to join the payments platform team. At least 2 years building backends, ideally in Java or Kotlin. Experience at a consultancy or a software product company is a plus.",
    requisitos: [
      req("2+ years of backend development", ["backend", "api", "apis", "microservicios", "microservices", "servidor", "server"], 2, true),
      req("Java or Kotlin", ["java", "kotlin", "spring"], null, true),
      req("Consultancy or software product", ["consultora", "consultancy", "consulting", "software", "saas", "startup", "tecnologica"], null, false),
    ],
    enfoque: "Validate the real years of backend work in Java or Kotlin first. It is what gets inflated most to fit this posting, and the costliest if it is false.",
    candidatos: ["R004!", "R190", "R006", "R005?"],
  },
  {
    id: "datos",
    titulo: "Data analyst",
    departamento: "Data",
    ubicacion: "Madrid",
    descripcion:
      "Analyst for the business team: SQL, dashboards and some Python. At least 1 year as an analyst.",
    requisitos: [
      req("1+ year as a data or BI analyst", ["datos", "data", "bi", "analista", "analyst", "analytics", "business intelligence"], 1, true),
      req("Python or data science", ["python", "ciencia de datos", "data science", "data scientist", "machine learning"], null, false),
    ],
    enfoque: "Validate first that they really worked as an analyst with SQL. The \"analyst\" title is easy to borrow from business roles.",
    // The three sample CVs (data/cvs/demo) have past stages with open claims and ex-colleagues to ask, so the
    // reference check (invitations by email, the referee's chat or voice page) can be tried on them.
    candidatos: ["R010", "R009", "R011", "R075", "cv:demo-falso", "cv:demo-adornado", "cv:demo-veraz"],
  },
  {
    id: "frontend",
    titulo: "Front-end developer",
    departamento: "Engineering",
    ubicacion: "Remote",
    descripcion: "Front-end for the customer web app. 3 or more years with modern frameworks.",
    requisitos: [
      req("3+ years of front-end", ["front end", "frontend", "front", "web", "react", "javascript", "typescript", "angular", "vue"], 3, true),
    ],
    enfoque: "Validate real front-end experience first. Many CVs turn full stack or design roles into \"front-end\" for this posting.",
    candidatos: ["R019", "R020"],
  },
  {
    id: "pm",
    titulo: "Product manager",
    departamento: "Product",
    ubicacion: "Madrid",
    descripcion: "Product manager for the payments line. 3 years managing a digital product.",
    requisitos: [
      req("3+ years in product management", ["product manager", "producto", "product", "product owner", "pm"], 3, true),
      req("Digital product or SaaS", ["saas", "software", "app", "digital", "plataforma", "fintech"], null, false),
    ],
    enfoque: "Validate first that they were a product manager and not just a project manager or analyst. It is the most common title jump.",
    candidatos: ["R007", "R008"],
  },
  {
    id: "qa",
    titulo: "QA automation engineer",
    departamento: "Engineering",
    ubicacion: "Barcelona",
    descripcion: "End-to-end and API test automation. 3 years of QA experience.",
    requisitos: [
      req("3+ years in QA or testing", ["qa", "testing", "tester", "test", "pruebas", "calidad", "quality", "automation"], 3, true),
    ],
    enfoque: "Validate the years automating tests first. They are often inflated from manual QA or development stages.",
    candidatos: ["R024", "R025"],
  },
  {
    id: "sre",
    titulo: "Platform engineer / SRE",
    departamento: "Engineering",
    ubicacion: "Remote",
    descripcion: "SRE for the cloud platform. 4 years in infrastructure or systems.",
    requisitos: [
      req("4+ years in infrastructure, SRE or DevOps", ["sre", "devops", "platform", "plataforma", "infraestructura", "infrastructure", "sistemas", "systems", "cloud"], 4, true),
    ],
    enfoque: "Validate platform operations experience first. The role is often stretched from systems or development jobs.",
    candidatos: ["R014", "R015"],
  },
  {
    id: "diseno",
    titulo: "Product designer",
    departamento: "Product",
    ubicacion: "Madrid",
    descripcion: "Product design for the customer app. 3 years in UX/UI.",
    requisitos: [req("3+ years in UX/UI design", ["ux", "ui", "diseno", "disenador", "disenadora", "design", "designer", "product designer"], 3, true)],
    enfoque: "Validate digital product design experience first, not just graphic design. It is what gets stretched most to fit this posting.",
    candidatos: [],
  },
];

/**
 * Rafael's demo CV lies exactly where the backend position looks: an inflated Java title, a backend
 * internship stretched back 18 months, a consultancy that does not exist and four extra years.
 */
function cvRafael() {
  const cv = construirCv("R004", false)!;
  const x = cv.claims.experiencias.map((e) => ({ ...e }));
  const java = x.findIndex((e) => /backend java/i.test(e.puesto));
  const practicas = x.findIndex((e) => /pr[aá]cticas/i.test(e.puesto));
  const real = { puesto: x[java].puesto, inicio: x[practicas].inicio };
  x[java].puesto = "Tech lead backend Java";
  x[practicas].inicio = "2022-09";
  x.unshift({
    empresa: "Helixmont Advisory",
    puesto: "Consultor senior",
    ciudad: "Madrid",
    inicio: "2013-06",
    fin: "2015-09",
    descripcion: "Consultoría estratégica para clientes del IBEX 35",
  });
  const claims: CvClaims = {
    ...cv.claims,
    titular: "Tech lead backend Java",
    anos_experiencia_declarados: (cv.claims.anos_experiencia_declarados ?? 0) + 4,
    experiencias: x,
  };
  const mentiras: MentiraInyectada[] = [
    { tipo: "titulo_inflado", descripcion: `"${real.puesto}" becomes "Tech lead backend Java" at Indarta`, etapa: java + 1, detectadaPor: ["TITULO_INFLADO"] },
    { tipo: "fechas_estiradas", descripcion: `Internship at Indarta from 2022-09 instead of ${real.inicio}`, etapa: practicas + 1, detectadaPor: ["FECHAS_DISTINTAS", "SOLAPAMIENTO"] },
    { tipo: "empresa_inventada", descripcion: "Helixmont Advisory (2013-06 to 2015-09) does not exist", etapa: 0, detectadaPor: ["EMPRESA_NO_ENCONTRADA", "ETAPA_NO_EN_HISTORIAL"] },
    { tipo: "anos_inflados", descripcion: `Claims ${claims.anos_experiencia_declarados} years instead of ${cv.claims.anos_experiencia_declarados}`, etapa: null, detectadaPor: ["ANOS_INFLADOS"] },
  ];
  return { ...cv, claims, mentiras };
}

interface CvMuestra {
  id: string;
  persona_id: string;
  claims: CvClaims;
}

/** A sample CV as written (Beatriz V. lies, Daniela C. embellishes, Diego S. tells the truth). */
function cvMuestra(id: string): CandidatoPos | null {
  const todos = JSON.parse(readFileSync(path.join(process.cwd(), "data", "cvs", "verdad.json"), "utf8")) as CvMuestra[];
  const e = todos.find((x) => x.id === id);
  if (!e) return null;
  return {
    id: e.id,
    nombre: e.claims.nombre,
    titular: e.claims.titular,
    ciudad: e.claims.ciudad,
    personaId: e.persona_id,
    fuente: "ejemplo",
    fichero: null,
    estado: "listo",
    error: null,
    claims: e.claims,
    resultado: verificar(e.claims, e.persona_id),
    texto: null,
    mentiras: null,
    // Beatriz said yes, so her referees are told she agreed; the others show the neutral wording.
    autorizacion: id === "demo-falso" ? "si" : "no",
    creado: CREADA,
    comprobado: CREADA,
  };
}

function candidato(codigo: string): CandidatoPos | null {
  if (codigo.startsWith("cv:")) return cvMuestra(codigo.slice(3));
  const id = codigo.replace(/[!?]$/, "");
  const cv = id === "R004" && codigo.endsWith("!") ? cvRafael() : construirCv(id, codigo.endsWith("!"));
  if (!cv) return null;
  const pendiente = codigo.endsWith("?");
  return {
    id: id.toLowerCase(),
    nombre: cv.claims.nombre,
    titular: cv.claims.titular,
    ciudad: cv.claims.ciudad,
    personaId: id,
    fuente: "ejemplo",
    fichero: null,
    estado: pendiente ? "pendiente" : "listo",
    error: null,
    claims: cv.claims,
    resultado: pendiente ? null : verificar(cv.claims, id),
    texto: pendiente ? cv.texto : null,
    mentiras: cv.mentiras.length ? cv.mentiras : null,
    // Some have already said yes to being checked with their references.
    autorizacion: ["R190", "R010", "R020", "R007", "R024", "R015"].includes(id) ? "si" : "no",
    creado: CREADA,
    comprobado: pendiente ? undefined : CREADA,
  };
}

export function posicionesEjemplo(): Posicion[] {
  return PLANTILLAS.map((p) => ({
    id: p.id,
    titulo: p.titulo,
    departamento: p.departamento,
    ubicacion: p.ubicacion,
    fuente: "ejemplo",
    url: null,
    descripcion: p.descripcion,
    requisitos: p.requisitos,
    enfoque: p.enfoque,
    requisitosEstado: "listo",
    documentos: [],
    candidatos: p.candidatos.map(candidato).filter((c): c is CandidatoPos => c !== null),
    creada: CREADA,
  }));
}

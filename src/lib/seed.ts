// Example positions for the demo: Derporis (a software scale-up in the dataset) hiring, with candidates
// taken from the network and checked by the real engine. The dataset has no job openings: the positions
// and their requirements are made up, the candidates' histories and results are not.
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
  /** Persona ids; a trailing "!" injects the demo lies, a trailing "?" leaves the CV unchecked. */
  candidatos: string[];
}

const PLANTILLAS: Plantilla[] = [
  {
    id: "backend",
    titulo: "Desarrollador/a backend",
    departamento: "Ingeniería",
    ubicacion: "Madrid",
    descripcion:
      "Buscamos una persona para el equipo de plataforma de pagos. Al menos 2 años desarrollando backend, idealmente en Java o Kotlin. Valoramos experiencia en consultora o producto de software.",
    requisitos: [
      req("2+ años de desarrollo backend", ["backend", "api", "apis", "microservicios", "servidor", "server"], 2, true),
      req("Java o Kotlin", ["java", "kotlin", "spring"], null, true),
      req("Consultora o producto de software", ["consultora", "software", "saas", "startup", "tecnologica"], null, false),
    ],
    enfoque: "Valida primero los años reales de backend en Java o Kotlin: es lo que más se infla para encajar en esta oferta y lo más caro si es falso.",
    candidatos: ["R004!", "R190", "R006", "R005?"],
  },
  {
    id: "datos",
    titulo: "Analista de datos",
    departamento: "Datos",
    ubicacion: "Madrid",
    descripcion:
      "Analista para el equipo de negocio: SQL, cuadros de mando y algo de Python. Al menos 1 año como analista.",
    requisitos: [
      req("1+ año como analista de datos o BI", ["datos", "data", "bi", "analista", "analytics", "business intelligence"], 1, true),
      req("Python o ciencia de datos", ["python", "ciencia de datos", "data scientist", "machine learning"], null, false),
    ],
    enfoque: "Valida primero que haya trabajado de verdad como analista con SQL: el título de «analista» se adapta fácil desde puestos de negocio.",
    candidatos: ["R010", "R009", "R011", "R075"],
  },
  {
    id: "frontend",
    titulo: "Desarrollador/a front-end",
    departamento: "Ingeniería",
    ubicacion: "Remoto",
    descripcion: "Front-end para la app web de clientes. 3 años o más con frameworks modernos.",
    requisitos: [
      req("3+ años de front-end", ["front end", "frontend", "front", "web", "react", "javascript", "typescript", "angular", "vue"], 3, true),
    ],
    enfoque: "Valida primero la experiencia real en front-end: muchos CV convierten puestos full stack o de diseño en «front-end» para esta oferta.",
    candidatos: ["R019", "R020"],
  },
  {
    id: "pm",
    titulo: "Product manager",
    departamento: "Producto",
    ubicacion: "Madrid",
    descripcion: "Product manager para la línea de pagos. 3 años gestionando producto digital.",
    requisitos: [
      req("3+ años en gestión de producto", ["product manager", "producto", "product owner", "pm"], 3, true),
      req("Producto digital o SaaS", ["saas", "software", "app", "digital", "plataforma", "fintech"], null, false),
    ],
    enfoque: "Valida primero que haya sido product manager y no solo project manager o analista: es el salto de título más habitual.",
    candidatos: ["R007", "R008"],
  },
  {
    id: "qa",
    titulo: "QA automation engineer",
    departamento: "Ingeniería",
    ubicacion: "Barcelona",
    descripcion: "Automatización de pruebas end-to-end y de API. 3 años de experiencia en QA.",
    requisitos: [
      req("3+ años en QA o testing", ["qa", "testing", "tester", "test", "pruebas", "calidad", "automation"], 3, true),
    ],
    enfoque: "Valida primero los años automatizando pruebas: suelen inflarse a partir de etapas de QA manual o de desarrollo.",
    candidatos: ["R024", "R025"],
  },
  {
    id: "sre",
    titulo: "Platform engineer / SRE",
    departamento: "Ingeniería",
    ubicacion: "Remoto",
    descripcion: "SRE para la plataforma en la nube. 4 años en infraestructura o sistemas.",
    requisitos: [
      req("4+ años en infraestructura, SRE o DevOps", ["sre", "devops", "platform", "plataforma", "infraestructura", "sistemas", "cloud"], 4, true),
    ],
    enfoque: "Valida primero la experiencia en operación de plataformas: el puesto se suele estirar desde roles de sistemas o desarrollo.",
    candidatos: ["R014", "R015"],
  },
  {
    id: "diseno",
    titulo: "Diseñador/a de producto",
    departamento: "Producto",
    ubicacion: "Madrid",
    descripcion: "Diseño de producto para la app de clientes. 3 años en UX/UI.",
    requisitos: [req("3+ años en diseño UX/UI", ["ux", "ui", "diseno", "disenador", "disenadora", "product designer"], 3, true)],
    enfoque: "Valida primero la experiencia en diseño de producto digital, no solo gráfico: es lo que más se adapta para encajar en esta oferta.",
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
    { tipo: "titulo_inflado", descripcion: `"${real.puesto}" pasa a "Tech lead backend Java" en Indarta`, etapa: java + 1, detectadaPor: ["TITULO_INFLADO"] },
    { tipo: "fechas_estiradas", descripcion: `Prácticas en Indarta desde 2022-09 en vez de ${real.inicio}`, etapa: practicas + 1, detectadaPor: ["FECHAS_DISTINTAS", "SOLAPAMIENTO"] },
    { tipo: "empresa_inventada", descripcion: "Helixmont Advisory (2013-06 – 2015-09) no existe", etapa: 0, detectadaPor: ["EMPRESA_NO_ENCONTRADA", "ETAPA_NO_EN_HISTORIAL"] },
    { tipo: "anos_inflados", descripcion: `Declara ${claims.anos_experiencia_declarados} años en vez de ${cv.claims.anos_experiencia_declarados}`, etapa: null, detectadaPor: ["ANOS_INFLADOS"] },
  ];
  return { ...cv, claims, mentiras };
}

function candidato(codigo: string): CandidatoPos | null {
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

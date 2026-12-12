// Demo CVs built from a dataset person, optionally with lies injected.
// The injected lies are the ground truth for the live demo and for scripts/eval.ts.
import { historialPorPersona, personaPorId, personas } from "./data";
import { aMeses, rangoPuesto } from "./checks";
import type { ClaimedStage, CvClaims, MentiraInyectada } from "./types";

const EMPRESAS_FALSAS = ["Vertexia Global Partners", "Quantiva Consulting", "Helixmont Advisory", "Brightlane Ventures"];

function deMeses(m: number): string {
  return `${Math.floor(m / 12)}-${String((m % 12) + 1).padStart(2, "0")}`;
}

function hash(s: string): number {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}

export interface DemoCv {
  persona_id: string;
  texto: string;
  claims: CvClaims;
  mentiras: MentiraInyectada[];
}

export function personasDemo() {
  return personas
    .filter((p) => (historialPorPersona.get(p.id)?.length ?? 0) >= 2)
    .map((p) => ({ id: p.id, nombre: p.nombre_ficticio, rol: p.rol_actual }));
}

// The dataset has no languages or certifications: demo CVs state plausible ones, the same every time.
const REGIONAL: Record<string, string> = { "Cataluña": "Catalán", Galicia: "Gallego", "País Vasco": "Euskera", "Comunidad Valenciana": "Valenciano" };
const NIVEL_INGLES = ["B1", "B2", "B2", "C1", "C1", "C2"];

function idiomasDe(p: { id: string; comunidad_autonoma?: string; seniority: string }): { idioma: string; nivel: string | null }[] {
  const h = hash(`${p.id}:idiomas`);
  const senior = /Senior|Mánager|Director|C-level/.test(p.seniority);
  const ingles = NIVEL_INGLES[(h % 4) + (senior ? 2 : 0)];
  const regional = p.comunidad_autonoma ? REGIONAL[p.comunidad_autonoma] : undefined;
  return [
    { idioma: "Español", nivel: "nativo" },
    ...(regional ? [{ idioma: regional, nivel: h % 3 === 0 ? "B2" : "nativo" }] : []),
    { idioma: "Inglés", nivel: ingles },
    ...(h % 7 === 0 ? [{ idioma: "Francés", nivel: "B1" }] : []),
  ];
}

const CERTIFICACIONES: Record<string, string[]> = {
  "Tecnología": ["AWS Certified Solutions Architect – Associate", "Professional Scrum Master I", "Certified Kubernetes Administrator"],
  "Industria y energía": ["GWO Basic Safety Training", "Técnico superior en PRL", "Lean Six Sigma Green Belt"],
  "Finanzas y seguros": ["CFA nivel I", "Certificado EFA", "Professional Scrum Product Owner I"],
  "Construcción e inmobiliaria": ["PMP", "Evaluador BREEAM", "Técnico superior en PRL"],
  "Marketing y RR. HH.": ["Google Ads Search", "HubSpot Inbound Marketing", "SHRM-CP"],
  "Salud": ["Soporte vital avanzado (ERC)", "Certificado en gestión sanitaria"],
  "Derecho y consultoría": ["PMP", "Certified Information Privacy Professional (CIPP/E)"],
  "Cultura, medios y diseño": ["Adobe Certified Professional", "Certificado de piloto de drones (AESA)"],
  "Logística": ["Lean Six Sigma Green Belt", "Certificado APICS CSCP"],
  "Hostelería, turismo y ocio": ["Manipulador de alimentos", "Certificado de sumiller"],
  "Sector público y tercer sector": ["PMP", "Certificado en gestión de proyectos europeos"],
  "Ciencia e investigación": ["Google Professional Data Engineer", "Certificado de buenas prácticas de laboratorio"],
};

function certificacionesDe(p: { id: string; area: string }): string[] {
  const lista = CERTIFICACIONES[p.area] ?? [];
  const h = hash(`${p.id}:certs`);
  const cuantas = Math.min(lista.length, h % 3);
  return Array.from({ length: cuantas }, (_, i) => lista[(h + i) % lista.length]).filter((x, i, a) => a.indexOf(x) === i);
}

export function construirCv(personaId: string, conMentiras: boolean): DemoCv | null {
  const p = personaPorId.get(personaId);
  const etapas = historialPorPersona.get(personaId);
  if (!p || !etapas?.length) return null;

  const experiencias: ClaimedStage[] = etapas.map((e) => ({
    empresa: e.empresa_id ? e.empresa : "Autónomo/a",
    puesto: e.puesto,
    ciudad: e.ciudad,
    inicio: e.inicio,
    fin: e.fin || null,
    descripcion: e.descripcion,
  }));
  let anos = p.anos_experiencia_total;
  let titular = p.rol_actual;
  const mentiras: MentiraInyectada[] = [];

  if (conMentiras) {
    const mujer = p.genero === "Mujer";
    // 1. Inflate the title of the most recent stage that has room to grow.
    const idx = [...experiencias.keys()].reverse().find((i) => rangoPuesto(experiencias[i].puesto) <= 4);
    if (idx !== undefined) {
      const antes = experiencias[idx].puesto;
      const nuevo = `${mujer ? "Directora" : "Director"} de ${etapas[idx].area || "operaciones"}`;
      experiencias[idx] = { ...experiencias[idx], puesto: nuevo };
      if (idx === experiencias.length - 1) titular = nuevo;
      mentiras.push({
        tipo: "titulo_inflado",
        descripcion: `"${antes}" becomes "${nuevo}" at ${experiencias[idx].empresa}`,
        etapa: idx,
        detectadaPor: ["TITULO_INFLADO"],
      });
    }

    // 2. Stretch the start of another stage 18 months back.
    const estirable = [...experiencias.keys()].find((i) => i !== idx && experiencias[i].empresa !== "Autónomo/a");
    if (estirable !== undefined) {
      const antes = experiencias[estirable].inicio;
      const nuevo = deMeses(aMeses(antes)! - 18);
      experiencias[estirable] = { ...experiencias[estirable], inicio: nuevo };
      mentiras.push({
        tipo: "fechas_estiradas",
        descripcion: `${experiencias[estirable].empresa}: starts in ${nuevo} instead of ${antes}`,
        etapa: estirable,
        detectadaPor: ["FECHAS_DISTINTAS", "SOLAPAMIENTO"],
      });
    }

    // 3. Add a stage at a company that does not exist, two years before the first one.
    const primera = aMeses(experiencias[0].inicio)!;
    const falsa: ClaimedStage = {
      empresa: EMPRESAS_FALSAS[hash(personaId) % EMPRESAS_FALSAS.length],
      puesto: mujer ? "Consultora senior" : "Consultor senior",
      ciudad: "Madrid",
      inicio: deMeses(primera - 30),
      fin: deMeses(primera - 2),
      descripcion: "Consultoría estratégica para clientes del IBEX 35",
    };
    experiencias.unshift(falsa);
    for (const m of mentiras) if (m.etapa !== null) m.etapa += 1;
    mentiras.push({
      tipo: "empresa_inventada",
      descripcion: `${falsa.empresa} (${falsa.inicio} – ${falsa.fin}) doesn't exist`,
      etapa: 0,
      detectadaPor: ["EMPRESA_NO_ENCONTRADA", "ETAPA_NO_EN_HISTORIAL"],
    });

    // 4. Round the experience up.
    anos = p.anos_experiencia_total + 4;
    mentiras.push({
      tipo: "anos_inflados",
      descripcion: `Claims ${anos} years instead of ${p.anos_experiencia_total}`,
      etapa: null,
      detectadaPor: ["ANOS_INFLADOS"],
    });
  }

  const idiomas = idiomasDe(p);
  const certificaciones = certificacionesDe(p);
  const claims: CvClaims = {
    nombre: p.nombre_ficticio,
    titular,
    ciudad: p.ciudad,
    anos_experiencia_declarados: anos,
    experiencias,
    formacion: p.formacion ? [p.formacion] : [],
    logros: [],
    idiomas,
    certificaciones,
  };

  const fecha = (ym: string | null) => (ym ? ym.split("-").reverse().join("/") : "actualidad");
  const texto = [
    p.nombre_ficticio.toUpperCase(),
    `${titular} · ${p.ciudad}`,
    "",
    "PERFIL",
    `${anos} años de experiencia. ${p.trayectoria}`,
    "",
    "EXPERIENCIA",
    ...[...experiencias].reverse().flatMap((x) => [
      `${x.puesto} — ${x.empresa}${x.ciudad ? ` (${x.ciudad})` : ""}`,
      `${fecha(x.inicio)} – ${fecha(x.fin)}`,
      x.descripcion ? `${x.descripcion}.` : "",
      "",
    ]),
    "FORMACIÓN",
    p.formacion || "—",
    ...(certificaciones.length ? ["", "CERTIFICACIONES", ...certificaciones] : []),
    "",
    "IDIOMAS",
    idiomas.map((i) => (i.nivel ? `${i.idioma} (${i.nivel})` : i.idioma)).join(", "),
  ].join("\n");

  return { persona_id: personaId, texto, claims, mentiras };
}

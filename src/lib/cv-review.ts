// The candidate's own check of a CV they upload (/me/verify): each line set against the network and, if they
// add it, their Social Security work-life report (informe de vida laboral).
//
// This is the candidate's view, not the recruiter's. The same facts the recruiter sees as "Revisar" or
// "Alto riesgo" are written here as things worth a look, with the usual innocent reason first and one thing
// they can do about it. Nothing is called false or a risk, and nothing is shown that the data doesn't say.
// Pure and deterministic: Claude only reads the documents (claude.ts).
import { aMeses, verificar } from "./checks";
import { normalizar } from "./data";
import type { Codigo, CvClaims, Hallazgo, Referente } from "./types";
import type { VidaLaboral } from "./claude";

/** Never "desmentida" here: a line that doesn't match is something to look at, not a verdict. */
export type EstadoRevision = "verificada" | "matizada" | "pendiente";

export interface LineaRevisada {
  id: string;
  tipo: "experiencia" | "formacion";
  titulo: string;
  detalle: string;
  estado: EstadoRevision;
  /** What we found, in one line. */
  nota: string;
  /** What they could do about it, when there is something. */
  sugerencia: string | null;
  /** Where the confirmation comes from, e.g. "Work-life report". */
  fuentes: string[];
  /** The dates the work-life report gives for this job, e.g. "Sep 2018 – Dec 2021"; null if it isn't on it or wasn't added. */
  registro: string | null;
}

export interface Colega {
  nombre: string;
  motivo: string;
  linea: string;
}

export interface RevisionCv {
  nombre: string;
  titular: string | null;
  ciudad: string | null;
  lineas: LineaRevisada[];
  /** Things about the CV as a whole (dates, years of experience), written gently. */
  notas: { titulo: string; texto: string }[];
  /** Jobs on the work-life report that the CV doesn't mention: private, only shown to them. */
  noEnCv: { empresa: string; fechas: string }[];
  colegas: Colega[];
  vidaLaboral: "no" | "cruzada" | "no_reconocida";
  /** The report seems to belong to someone else. */
  otroTitular: string | null;
}

// ---------- dates ----------
const MES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const HOY = aMeses("2026-12")!;
/** aMeses counts year * 12 + month - 1. */
const mes = (m: number) => `${MES[m % 12]} ${Math.floor(m / 12)}`;
const mesYm = (ym: string | null) => (ym && aMeses(ym) ? mes(aMeses(ym)!) : "today");
/** YYYY-MM-DD or YYYY-MM to months. */
const deFecha = (f: string | null | undefined) => aMeses(f?.slice(0, 7));
const meses = (n: number) => (n === 1 ? "1 month" : n < 24 ? `${n} months` : `${Math.round(n / 12)} years`);

// ---------- the work-life report ----------
interface Tramo {
  empresa: string;
  autonomo: boolean;
  ini: number;
  fin: number | null; // null: still open
  parcial: number | null;
}

/** Contract renewals with the same employer show as several rows: joined when less than two months apart. */
export function tramosDe(v: VidaLaboral): Tramo[] {
  const filas = v.altas
    .map((a) => ({ empresa: a.empresa, autonomo: a.regimen === "autonomos", ini: deFecha(a.alta), fin: a.baja ? deFecha(a.baja) : null, parcial: a.parcial }))
    .filter((a): a is Tramo => a.ini !== null)
    .sort((a, b) => a.ini - b.ini);
  const out: Tramo[] = [];
  for (const f of filas) {
    const prev = out.findLast((t) => mismaEmpresa(t.empresa, f.empresa) && t.autonomo === f.autonomo);
    if (prev && prev.fin !== null && f.ini - prev.fin <= 2) {
      prev.fin = f.fin === null ? null : Math.max(prev.fin, f.fin);
      if (f.parcial !== null && f.parcial < 100) prev.parcial = Math.min(prev.parcial ?? 100, f.parcial);
    } else out.push({ ...f });
  }
  return out;
}

const VACIAS = new Set(["s", "l", "u", "slu", "sa", "sl", "sociedad", "anonima", "limitada", "cb", "coop", "the", "de", "del", "la", "el", "y", "and", "consultoria", "servicios", "holding"]);
const palabras = (s: string) => normalizar(s).split(" ").filter((w) => w.length > 1 && !VACIAS.has(w));
const AUTONOMO = /aut[oó]nom|freelance|self[- ]employed|cuenta propia|reta\b|independ/i;

/** "Nubeca" and "NUBECA CONSULTORIA S.L." are the same employer; so are "Banco Meridia" and "BANCO MERIDIA SA". */
export function mismaEmpresa(a: string, b: string): boolean {
  const pa = palabras(a);
  const pb = palabras(b);
  if (!pa.length || !pb.length) return false;
  const [corta, larga] = pa.length <= pb.length ? [pa, pb] : [pb, pa];
  return corta.every((w) => larga.includes(w));
}

/** The report's span for a CV line: same employer (or self-employment), the one whose dates overlap most. */
function tramoPara(x: CvClaims["experiencias"][number], tramos: Tramo[], usados: Set<Tramo>): Tramo | null {
  const autonomo = AUTONOMO.test(`${x.empresa} ${x.puesto}`);
  const ini = aMeses(x.inicio);
  const fin = x.fin ? aMeses(x.fin) ?? HOY : HOY;
  const candidatos = tramos.filter((t) => !usados.has(t) && (autonomo ? t.autonomo : mismaEmpresa(t.empresa, x.empresa)));
  if (!candidatos.length) return null;
  if (ini === null) return candidatos[0];
  const solape = (t: Tramo) => Math.min(fin, t.fin ?? HOY) - Math.max(ini, t.ini);
  return candidatos.sort((p, q) => solape(q) - solape(p) || Math.abs(p.ini - ini) - Math.abs(q.ini - ini))[0];
}

// ---------- gentle wording of the network check ----------
/** One sentence per kind of finding, for the candidate. Codes that compare with a network member's own history are left out: this person isn't one. */
const SUAVE: Partial<Record<Codigo, (h: Hallazgo, claims: CvClaims) => { titulo: string; texto: string } | null>> = {
  FECHAS_IMPOSIBLES: (h, c) => ({
    titulo: "A date to double-check",
    texto: `The dates of ${linea(h, c)} look swapped or set in the future. Probably a typo; fixing it keeps the line easy to confirm.`,
  }),
  SIN_FECHAS: (h, c) => ({ titulo: "A line without dates", texto: `${cap(linea(h, c))} has no dates. Adding a start and end month lets us confirm it.` }),
  SOLAPAMIENTO: (h) => ({
    titulo: "Two jobs at the same time",
    texto: `${h.detalle.split(". ")[0]}. That's often fine (part-time, freelance, a handover). A short note on the CV saves the question.`,
  }),
  HUECO: (h) => ({
    titulo: "Some time between jobs",
    texto: `${h.detalle.replace(/\.$/, "")}. Most careers have a pause like this. If you like, one line on it (studies, care, travel) helps the reader.`,
  }),
  SALTO_SENIORITY: (h) => ({
    titulo: "A quick step up",
    texto: `${h.detalle.replace(/\.$/, "")}. Nothing wrong with that; a line on what changed makes it easy to follow.`,
  }),
  ANOS_INFLADOS: (h) => {
    const m = /Claims (\d+(?:\.\d+)?) years, but their first stage started ([\d.]+) years ago/.exec(h.detalle);
    if (!m) return null;
    return {
      titulo: "Years of experience",
      texto: `Your CV mentions ${m[1]} years of experience, and the dates on it add up to about ${Math.round(Number(m[2]))}. If you count earlier work that isn't listed, adding it makes the number easy to follow.`,
    };
  },
};
const linea = (h: Hallazgo, c: CvClaims) => (h.etapa === null ? "one line" : `${c.experiencias[h.etapa].puesto} at ${c.experiencias[h.etapa].empresa}`);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// ---------- the review ----------
export function revisarCvCandidato(claims: CvClaims, vida: VidaLaboral | null): RevisionCv {
  // The uploader is never matched to a network member: their own CV is checked as an outside CV.
  const check = verificar(claims, null, true);
  const reconocida = Boolean(vida?.es_vida_laboral && vida.altas.length);
  const tramos = reconocida ? tramosDe(vida!) : [];
  const usados = new Set<Tramo>();
  const colegas: Colega[] = [];

  const lineas: LineaRevisada[] = claims.experiencias.map((x, i) => {
    const id = `exp-${i}`;
    const base = { id, tipo: "experiencia" as const, titulo: x.puesto, detalle: `${x.empresa} · ${mesYm(x.inicio)} – ${x.fin ? mesYm(x.fin) : "today"}` };
    const enRegistro = check.etapas[i]?.empresa_registro ?? null;
    const refs = check.referentes.filter((r) => r.etapa === i);
    for (const r of refs.slice(0, 2)) if (!colegas.some((c) => c.nombre === r.nombre)) colegas.push({ nombre: r.nombre, motivo: motivoDe(r, x.empresa), linea: id });
    const quienPuede = refs.length
      ? `${refs.length === 1 ? "1 person" : `${refs.length} people`} in the network ${refs.length === 1 ? "was" : "were"} at ${x.empresa} at the same time and could confirm it.`
      : "A former colleague can confirm it.";

    if (reconocida) {
      const t = tramoPara(x, tramos, usados);
      if (t) {
        usados.add(t);
        const fuentes = ["Work-life report", ...(enRegistro ? ["Company register"] : [])];
        const fechas = `${mes(t.ini)} – ${t.fin === null ? "today" : mes(t.fin)}`;
        const ini = aMeses(x.inicio);
        const fin = x.fin ? aMeses(x.fin) : null;
        const dIni = ini === null ? 0 : Math.abs(ini - t.ini);
        const dFin = fin === null || t.fin === null ? 0 : Math.abs(fin - t.fin);
        const parcial = t.parcial !== null && t.parcial < 100 ? ` It's registered as part-time (${t.parcial}%), which you may want to mention.` : "";

        if (x.fin === null && t.fin !== null && HOY - t.fin > 2)
          return {
            ...base,
            estado: "matizada",
            nota: `Your work-life report shows this job until ${mes(t.fin)}.`,
            sugerencia: `If you've moved on, setting the end date to ${mes(t.fin)} keeps your CV and your record in step.${parcial}`,
            fuentes,
            registro: fechas,
          };
        if (Math.max(dIni, dFin) >= 3)
          return {
            ...base,
            estado: "matizada",
            nota: `Your work-life report shows ${fechas}, ${meses(Math.max(dIni, dFin))} from the dates on your CV.`,
            sugerencia: `Small differences are common (a trial period, a contract signed later, an internship before). Matching the dates, or adding a note, keeps it clear.${parcial}`,
            fuentes,
            registro: fechas,
          };
        return { ...base, estado: "verificada", nota: `Matches your work-life report: ${fechas}.${parcial}`, sugerencia: null, fuentes, registro: fechas };
      }
      return {
        ...base,
        estado: "pendiente",
        nota: "We didn't find this one in your work-life report.",
        sugerencia: `That's normal for work abroad, internships, freelance work or a company registered under another name. ${quienPuede}`,
        fuentes: enRegistro ? ["Company register"] : [],
        registro: null,
      };
    }

    // Without the report: what the network can say.
    return {
      ...base,
      estado: "pendiente",
      nota: enRegistro ? `${enRegistro} is in our company register.` : "This company isn't in our register yet, which is common for smaller or foreign companies.",
      sugerencia: `Add your work-life report to confirm it right away. ${quienPuede}`,
      fuentes: enRegistro ? ["Company register"] : [],
      registro: null,
    };
  });

  claims.formacion.forEach((f, i) =>
    lineas.push({
      id: `for-${i}`,
      tipo: "formacion",
      titulo: f,
      detalle: "Education",
      estado: "pendiente",
      nota: "Studies don't appear on the work-life report.",
      sugerencia: "A copy of the certificate is enough to confirm it.",
      fuentes: [],
      registro: null,
    }),
  );

  const notas = check.hallazgos
    .filter((h) => SUAVE[h.codigo])
    .map((h) => SUAVE[h.codigo]!(h, claims))
    .filter((n): n is { titulo: string; texto: string } => n !== null);

  // The total time on the report against the years the CV claims.
  if (reconocida && claims.anos_experiencia_declarados != null) {
    const total = tramos.reduce((n, t) => n + ((t.fin ?? HOY) - t.ini + 1), 0) / 12;
    const declarados = claims.anos_experiencia_declarados;
    if (declarados > total + 1 && !notas.some((n) => n.titulo === "Years of experience"))
      notas.push({
        titulo: "Years of experience",
        texto: `Your CV mentions ${declarados} years and your work-life report adds up to about ${Math.round(total)}. Internships, work abroad and some freelance work don't appear on it, so a note on where the rest comes from makes it easy to follow.`,
      });
  }

  const noEnCv = tramos.filter((t) => !usados.has(t)).map((t) => ({ empresa: t.empresa, fechas: `${mes(t.ini)} – ${t.fin === null ? "today" : mes(t.fin)}` }));
  const otroTitular = reconocida && vida!.titular && claims.nombre && !nombresCoinciden(vida!.titular, claims.nombre) ? vida!.titular : null;

  return {
    nombre: claims.nombre,
    titular: claims.titular,
    ciudad: claims.ciudad,
    lineas,
    notas,
    noEnCv,
    colegas: colegas.slice(0, 5),
    vidaLaboral: !vida ? "no" : reconocida ? "cruzada" : "no_reconocida",
    otroTitular,
  };
}

/** "2025-09 – present" as "Sep 2025 – today". */
const coincidencia = (s: string) => s.replace(/(\d{4})-(\d{2})/g, (_, y, m) => `${MES[Number(m) - 1]} ${y}`).replace(/present/i, "today");
const motivoDe = (r: Referente, empresa: string) => `Overlapped with you at ${empresa}, ${coincidencia(r.coincidencia)}.${r.rol_actual ? ` Now ${r.rol_actual}.` : ""}`;

/** Reports write the name as "FERRER MOLINA, LUCIA": any shared word is enough. */
function nombresCoinciden(a: string, b: string): boolean {
  const pa = palabras(a);
  return palabras(b).some((w) => w.length > 2 && pa.includes(w));
}

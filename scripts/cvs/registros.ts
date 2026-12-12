// Builds the fictional HR records of the companies "in the network": data/registros_empresas/<empresa_id>.json.
// Each record is what that company's HR system would answer about a former employee:
// official title, dates, manager, yearly reviews, registered achievements and peer feedback.
// Everything derives from the kit's work history, so it is the truth the CVs in data/cvs/ are checked against:
// an inflated title, stretched dates or a stage that never happened contradict the record.
//
// Which companies are in the network: those with two or more kit people, plus every company
// named in the three demo PDFs. The rest are "outside": those stages can only be confirmed by witnesses.
//
// Run from the repo root, after scripts/cvs/generar.ts:
//   npx tsx scripts/cvs/registros.ts
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { buscarEmpresa, empresaPorId, historial, historialPorEmpresa, personaPorId, vecinos, type Etapa } from "../../src/lib/data";
import { rangoPuesto } from "../../src/lib/checks";
import type { CvClaims } from "../../src/lib/types";
import contenidoJson from "./contenido.json";

const RAIZ = process.cwd();
const SALIDA = path.join(RAIZ, "data", "registros_empresas");
const VERDAD = path.join(RAIZ, "data", "cvs", "verdad.json");

interface Extra {
  etapas?: Record<string, { logro?: { real: string } }>;
  registro?: Record<string, string>;
  feedback?: { de: string; empresa_id: string; texto: string }[];
}
const contenido = contenidoJson as unknown as Record<string, Extra>;

// ---------- helpers (same seeded generator as generar.ts) ----------
const aM = (ym: string) => Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)) - 1;
const HOY = aM("2026-12");
const finM = (e: Etapa) => (e.fin ? aM(e.fin) : HOY);
function hash(s: string): number {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return h;
}
function rng(semilla: string) {
  let a = hash(semilla);
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
type Rnd = () => number;
const elige = <T>(r: Rnd, xs: T[]): T => xs[Math.floor(r() * xs.length)];
function varios<T>(r: Rnd, xs: T[], n: number): T[] {
  const a = [...xs];
  const out: T[] = [];
  while (out.length < n && a.length) out.push(a.splice(Math.floor(r() * a.length), 1)[0]);
  return out;
}

// ---------- vocabulary ----------
const RESPONSABLES = ["Carmen Ortega", "Javier Molina", "Lucía Ferrer", "Andrés Pascual", "Marta Iglesias", "Sergio Cano", "Nuria Vidal", "Pablo Herrero", "Elena Quintana", "Raúl Bermejo", "Teresa Lorenzo", "Íñigo Arrieta", "Montse Roca", "Alberto Sanz", "Rocío Maldonado", "Guillermo Prats"];
const SISTEMAS = ["Workday", "SAP SuccessFactors", "Factorial", "Personio", "A3 Equipo", "Meta4"];
const FORTALEZAS = ["Fiabilidad en los plazos", "Trato con el cliente", "Autonomía", "Trabajo en equipo", "Rigor técnico", "Capacidad de aprendizaje", "Orden y documentación", "Iniciativa", "Comunicación con otras áreas", "Calma bajo presión", "Formación de compañeros nuevos", "Atención al detalle"];
const MEJORAS = ["Delegar más", "Avisar antes de los retrasos", "Documentar el trabajo", "Priorizar cuando hay varias urgencias", "Dar feedback a su equipo", "Visión de negocio", "Presentar resultados a dirección", "Decir que no a lo que queda fuera de alcance", "Inglés en reuniones", "Planificación a medio plazo"];
const etiqueta = (v: number) => (v < 2.5 ? "Por debajo de lo esperado" : v < 3.5 ? "Cumple lo esperado" : v < 4.5 ? "Supera lo esperado" : "Excepcional");
const frase = (v: number) => (v < 2.5 ? "Año por debajo de lo esperado, con objetivos sin cumplir." : v < 3.5 ? "Cumple con lo que se espera del puesto." : v < 4.5 ? "Buen año, por encima de lo esperado." : "Año excelente, referente en el equipo.");

function departamento(puesto: string, area: string): string {
  const p = puesto.toLowerCase();
  if (/selecci|rr\.?\s?hh|recursos humanos|hr |talent|recruit|personas/.test(p)) return "Personas";
  if (/venta|comercial|account|sdr|cuentas|export|closer|negocio/.test(p)) return "Comercial";
  if (/datos|data|software|desarroll|backend|front|qa|devops|plataforma|cto|sistemas/.test(p)) return "Tecnología";
  if (/marketing|comunicaci|contenido|marca/.test(p)) return "Marketing y comunicación";
  if (/financ|contab|controller|auditor|fiscal|tesorer/.test(p)) return "Finanzas";
  if (/calidad/.test(p)) return "Calidad";
  if (/mantenimiento/.test(p)) return "Mantenimiento";
  if (/proces|producci|planta|operari|montaje|fundici/.test(p)) return "Producción";
  if (/obra|proyecto|ingenier|arquitect|delineante/.test(p)) return "Proyectos e ingeniería";
  if (/enfermer|médic|medic|clínic|fisio/.test(p)) return "Asistencial";
  if (/recepci|hotel|cliente|reservas|guía|cocina|sala/.test(p)) return "Operaciones";
  return area || "Operaciones";
}
function contrato(puesto: string): string {
  const p = puesto.toLowerCase();
  if (/becari|prácticas|practicas|trainee/.test(p)) return "Prácticas";
  if (/eventual|temporal|interin|sustituci/.test(p)) return "Temporal";
  return "Indefinido";
}

/** The CV states achievements in first person; the company record states them in third. */
const enTercera = (s: string) =>
  s.replace(/^Participé/, "Participó").replace(/^Formé parte/, "Formó parte").replace(/^Colaboré/, "Colaboró").replace(/\bmi etapa\b/, "su etapa");

// ---------- who is in the network ----------
interface CvVerdad {
  id: string;
  archivo: string | null;
  persona_id: string;
  clase: string;
  claims: CvClaims;
  distorsiones: { tipo: string; gravedad: string; etapa: number | null }[];
}
const verdad: CvVerdad[] = existsSync(VERDAD) ? JSON.parse(readFileSync(VERDAD, "utf8")) : [];

const enRed = new Set<string>();
for (const [id, etapas] of historialPorEmpresa) if (new Set(etapas.map((e) => e.persona_id)).size >= 2) enRed.add(id);
for (const cv of verdad.filter((c) => c.archivo)) {
  for (const e of historial.filter((h) => h.persona_id === cv.persona_id && h.empresa_id)) enRed.add(e.empresa_id);
  for (const x of cv.claims.experiencias) {
    const emp = buscarEmpresa(x.empresa);
    if (emp) enRed.add(emp.empresa_id);
  }
}
const demoEmpresas = new Set<string>();
for (const cv of verdad.filter((c) => c.archivo)) for (const x of cv.claims.experiencias) {
  const emp = buscarEmpresa(x.empresa);
  if (emp) demoEmpresas.add(emp.empresa_id);
}

// ---------- one company record ----------
const solapan = (a: Etapa, b: Etapa) => aM(a.inicio) <= finM(b) && aM(b.inicio) <= finM(a);
const mesesJuntos = (a: Etapa, b: Etapa) => Math.min(finM(a), finM(b)) - Math.max(aM(a.inicio), aM(b.inicio)) + 1;

function registroEmpresa(empresaId: string) {
  const emp = empresaPorId.get(empresaId)!;
  const etapas = historialPorEmpresa.get(empresaId) ?? [];
  const rEmp = rng(`empresa:${empresaId}`);
  // Some companies only confirm dates and title, as many do in practice. The demo companies answer in full.
  const completo = demoEmpresas.has(empresaId) || rEmp() < 0.7;
  const personasIds = [...new Set(etapas.map((e) => e.persona_id))];

  const empleados = personasIds.map((pid, i) => {
    const p = personaPorId.get(pid)!;
    const mias = etapas.filter((e) => e.persona_id === pid).sort((a, b) => a.orden - b.orden);
    const r = rng(`empleado:${empresaId}:${pid}`);
    const base = 2.9 + rng(`eval:${pid}`)() * 1.6;
    const extra = contenido[pid];

    const periodos = mias.map((e) => {
      // Manager: a kit person who overlapped here with a higher title, otherwise an invented name.
      const jefe = etapas
        .filter((o) => o.persona_id !== pid && solapan(o, e) && rangoPuesto(o.puesto) > rangoPuesto(e.puesto) && rangoPuesto(o.puesto) >= 4)
        .sort((a, b) => mesesJuntos(b, e) - mesesJuntos(a, e))[0];
      return {
        puesto_oficial: e.puesto,
        departamento: departamento(e.puesto, e.area),
        centro: e.ciudad.replace(/^Extranjero \((.+)\)$/, "$1"),
        fecha_alta: e.inicio,
        fecha_baja: e.fin || null,
        tipo_contrato: contrato(e.puesto),
        responsable: jefe ? { nombre: personaPorId.get(jefe.persona_id)!.nombre_ficticio, persona_id: jefe.persona_id } : { nombre: elige(r, RESPONSABLES), persona_id: null },
        motivo_baja: e.fin ? (mias.some((o) => o.orden > e.orden) ? "Cambio de puesto o nueva contratación en la empresa" : contrato(e.puesto) === "Indefinido" ? elige(r, ["Baja voluntaria", "Baja voluntaria", "Baja voluntaria (cambio de empresa)", "Reestructuración"]) : "Fin de contrato") : null,
        evidencia: `historial ${pid}#${e.orden}`,
      };
    });

    const evaluaciones: { anio: number; valoracion: number; resultado: string; fortalezas: string[]; areas_de_mejora: string[]; comentario: string; evaluador: string }[] = [];
    const logros: { anio: number; descripcion: string; papel: string }[] = [];
    if (completo) {
      mias.forEach((e, k) => {
        const desde = Math.max(Number(e.inicio.slice(0, 4)), 2012); // no digital reviews before 2012
        const hasta = Number((e.fin || "2026-12").slice(0, 4));
        const anios: number[] = [];
        for (let a = desde; a <= hasta; a++) {
          const meses = Math.min(finM(e), aM(`${a}-12`)) - Math.max(aM(e.inicio), aM(`${a}-01`)) + 1;
          if (meses >= 4) anios.push(a);
        }
        anios.forEach((anio, j) => {
          if (evaluaciones.some((x) => x.anio === anio)) return;
          const v = Math.min(5, Math.max(1.5, Math.round((base + (r() - 0.5) * 0.9) * 2) / 2));
          const fortalezas = varios(r, FORTALEZAS, 2);
          // A strength and its opposite never appear in the same review.
          const mejoras = varios(r, MEJORAS.filter((m) => !(m === "Documentar el trabajo" && fortalezas.includes("Orden y documentación"))), v >= 4.5 ? 1 : 2);
          const propio = j === anios.length - 1 ? extra?.registro?.[String(e.orden)] : undefined;
          evaluaciones.push({
            anio,
            valoracion: v,
            resultado: etiqueta(v),
            fortalezas,
            areas_de_mejora: mejoras,
            comentario: propio ?? `${frase(v)} Destaca en ${fortalezas[0].toLowerCase()}. A mejorar: ${mejoras[0].toLowerCase()}.`,
            evaluador: periodos[k].responsable.nombre,
          });
        });
        const logro = extra?.etapas?.[String(e.orden)]?.logro?.real;
        if (logro)
          logros.push({
            anio: Number((e.fin || "2026-12").slice(0, 4)),
            descripcion: enTercera(logro),
            papel: /^(particip|form[eé] parte|colabor|el equipo|el hotel|entre )/i.test(logro) ? "Participante en un trabajo de equipo" : "Responsable directo",
          });
      });
    }

    // Peer feedback: kit colleagues who overlapped six months or more, the ones the person knows first.
    const feedback: { de_persona_id: string; de_nombre: string; coincidencia: string; relacion: string; volveria_a_trabajar: string; texto: string }[] = [];
    if (completo) {
      const colegas = new Map<string, { o: Etapa; e: Etapa }>();
      for (const e of mias) for (const o of etapas) {
        if (o.persona_id === pid || !solapan(o, e) || mesesJuntos(o, e) < 6) continue;
        const previo = colegas.get(o.persona_id);
        if (!previo || mesesJuntos(o, e) > mesesJuntos(previo.o, previo.e)) colegas.set(o.persona_id, { o, e });
      }
      const escritos = extra?.feedback?.filter((f) => f.empresa_id === empresaId) ?? [];
      const orden = [...colegas.entries()].sort(([a], [b]) => Number(Boolean(escritos.find((f) => f.de === b))) - Number(Boolean(escritos.find((f) => f.de === a))) || Number(vecinos.get(pid)?.has(b) ?? false) - Number(vecinos.get(pid)?.has(a) ?? false));
      for (const [otro, { o, e }] of orden.slice(0, 3)) {
        const rel = vecinos.get(pid)?.get(otro);
        const propio = escritos.find((f) => f.de === otro);
        const el = p.genero === "Mujer" ? "ella" : "él";
        const nombre = p.nombre_ficticio.split(" ")[0];
        const opina = rel && rel.cercania !== "Débil";
        feedback.push({
          de_persona_id: otro,
          de_nombre: personaPorId.get(otro)!.nombre_ficticio,
          coincidencia: `${e.inicio > o.inicio ? e.inicio : o.inicio} – ${finM(e) < finM(o) ? e.fin || "actualidad" : o.fin || "actualidad"}`,
          relacion: rel ? `${rel.tipo_relacion} (${rel.cercania.toLowerCase()})` : "Sin relación registrada",
          volveria_a_trabajar: propio || opina ? (base >= 3.2 ? "Sí" : "Con reservas") : "Sin opinión",
          texto:
            propio?.texto ??
            (opina
              ? base >= 3.9
                ? `Trabajé con ${nombre} en ${emp.nombre}. Trabaja de forma resolutiva y es fácil de tratar; volvería a trabajar con ${el}.`
                : `Coincidí con ${nombre} en ${emp.nombre}. Cumple con lo suyo, aunque no trabajamos mucho juntos.`
              : `Coincidimos en ${emp.nombre}, en equipos distintos. Confirmo que estaba allí en esas fechas; de su trabajo no puedo opinar con detalle.`),
        });
      }
    }

    const media = evaluaciones.length ? evaluaciones.reduce((s, x) => s + x.valoracion, 0) / evaluaciones.length : null;
    return {
      empleado_id: `${empresaId}-${String(i + 1).padStart(3, "0")}`,
      persona_id: pid,
      nombre: p.nombre_ficticio,
      titulacion_acreditada: completo && p.formacion ? p.formacion.split(" + ").map((f) => f.trim()) : null,
      periodos,
      evaluaciones,
      logros_registrados: logros,
      feedback_de_companeros: feedback,
      recontratable: media === null ? null : media >= 3 ? "Sí" : "Con reservas",
    };
  });

  return {
    empresa_id: empresaId,
    nombre: emp.nombre,
    descripcion: emp.descripcion,
    area: emp.area,
    tamano: emp.tamano,
    ciudad: emp.ciudad,
    sistema_rrhh: elige(rEmp, SISTEMAS),
    contacto_rrhh: `personas@${emp.nombre.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "")}.example`,
    nivel_de_respuesta: completo ? "completo" : "solo_fechas_y_puesto",
    comparte: completo ? ["fechas", "puesto", "responsable", "titulación acreditada", "evaluaciones", "logros registrados", "feedback de compañeros"] : ["fechas", "puesto", "responsable"],
    requiere_consentimiento_del_candidato: true,
    nota: "Evaluaciones digitales solo desde 2012. Registro ficticio generado a partir del kit del hackathon.",
    empleados,
  };
}

// ---------- write + how much of the CV database these records can settle ----------
rmSync(SALIDA, { recursive: true, force: true });
mkdirSync(SALIDA, { recursive: true });
const indice = [...enRed].sort().map((id) => {
  const reg = registroEmpresa(id);
  writeFileSync(path.join(SALIDA, `${id}.json`), JSON.stringify(reg, null, 2));
  return { empresa_id: id, nombre: reg.nombre, area: reg.area, nivel_de_respuesta: reg.nivel_de_respuesta, empleados: reg.empleados.length, evaluaciones: reg.empleados.reduce((s, e) => s + e.evaluaciones.length, 0), en_demo: demoEmpresas.has(id) };
});
writeFileSync(path.join(SALIDA, "indice.json"), JSON.stringify(indice, null, 2));

const completas = new Set(indice.filter((x) => x.nivel_de_respuesta === "completo").map((x) => x.empresa_id));
let etapasCv = 0;
let etapasEnRed = 0;
const porTipo = new Map<string, [number, number]>();
for (const cv of verdad) {
  const ids = cv.claims.experiencias.map((x) => buscarEmpresa(x.empresa)?.empresa_id ?? null);
  etapasCv += ids.length;
  etapasEnRed += ids.filter((id) => id && enRed.has(id)).length;
  for (const d of cv.distorsiones.filter((x) => x.gravedad !== "inocua")) {
    const id = d.etapa !== null ? ids[d.etapa] : null;
    // A record settles title, dates and "never worked here"; achievements and degrees need a full answer.
    const resuelve =
      d.tipo === "empresa_inventada" ? false
      : d.tipo === "logro_inflado" ? Boolean(id && completas.has(id))
      : d.tipo === "titulo_falso" ? historial.some((h) => h.persona_id === cv.persona_id && completas.has(h.empresa_id))
      : d.tipo.startsWith("anos_") ? false
      : Boolean(id && enRed.has(id));
    const [a, b] = porTipo.get(d.tipo) ?? [0, 0];
    porTipo.set(d.tipo, [a + (resuelve ? 1 : 0), b + 1]);
  }
}
console.log(`${indice.length} empresas en la red (${completas.size} responden completo, ${indice.length - completas.size} solo fechas y puesto) en data/registros_empresas/`);
console.log(`Empleados: ${indice.reduce((s, x) => s + x.empleados, 0)} · evaluaciones anuales: ${indice.reduce((s, x) => s + x.evaluaciones, 0)}`);
if (verdad.length) {
  console.log(`Etapas afirmadas en los ${verdad.length} CV: ${etapasCv}; en una empresa de la red: ${etapasEnRed}`);
  console.log("Distorsiones que un registro de empresa puede zanjar (de total):");
  for (const [k, [a, b]] of [...porTipo].sort()) console.log(`   ${k.padEnd(24)} ${a} de ${b}`);
}

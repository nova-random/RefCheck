// Offline eval of the full profile engine (the one the recruiter sees), no API calls: the original
// rules + the companies' HR records (evaluar.ts) + derived concerns, then the overall verdict from all of
// it (resultado-combinado.ts). Runs on the 200 written CVs of data/cvs/verdad.json, each with its known
// distortions, and says which ones the profile flags (false or doubtful on the claim they touch) and how
// often honest CVs get flagged. The verification agent and the achievement judge need a key: not here.
// Run: npm run eval:perfil            (or: npm run eval:perfil -- --json  for a machine-readable summary)
import { readFileSync } from "node:fs";
import path from "node:path";
import type { Perfil, Status } from "../src/app/candidate-profile/data";
import { verificar } from "../src/lib/checks";
import { evaluarCv } from "../src/lib/evaluar";
import type { CandidatoPos } from "../src/lib/positions";
import { perfilDe } from "../src/lib/profile";
import { combinarResultado, resolverDerivadas } from "../src/lib/resultado-combinado";
import { posicionesEjemplo } from "../src/lib/seed";
import type { CvClaims } from "../src/lib/types";

interface Distorsion {
  tipo: string;
  gravedad: "mentira" | "adorno" | "inocua";
  afirmado: string;
  etapa: number | null;
}
interface CvVerdad {
  id: string;
  persona_id: string | null;
  clase: "veraz" | "adornado" | "falso";
  claims: CvClaims;
  distorsiones: Distorsion[];
}

const todos = JSON.parse(readFileSync(path.join(process.cwd(), "data", "cvs", "verdad.json"), "utf8")) as CvVerdad[];
const pos = posicionesEjemplo()[0];
const json = process.argv.includes("--json");

/** The claims of the profile a distortion touches. */
function afectadas(d: Distorsion, perfil: Perfil, claims: CvClaims): string[] {
  const ids = perfil.checkOrder.filter((id) => !id.startsWith("pub-"));
  const deEtapa = (campo: string) => (d.etapa === null ? [] : ids.filter((id) => id === `e${d.etapa}-${campo}`));
  switch (d.tipo) {
    case "fechas_redondeadas":
    case "fechas_estiradas":
      return deEtapa("dates");
    case "puesto_un_escalon":
    case "puesto_dos_escalones":
      return deEtapa("role");
    case "titulo_falso": // a degree they don't have
      return ids.filter((id) => id.startsWith("edu"));
    case "empresa_inventada":
    case "etapa_en_empresa_real":
      return [...deEtapa("co"), ...deEtapa("role"), ...deEtapa("dates")];
    case "empresa_abreviada": // only the name is shortened: only the employer claim is about it
      return deEtapa("co");
    case "anos_redondeados":
    case "anos_inflados":
    case "solo_anos":
      return ids.filter((id) => id === "years");
    case "logro_inflado": {
      const k = claims.logros.findIndex((l) => d.afirmado.includes(l.slice(0, 30)) || l.includes(d.afirmado.slice(0, 30)));
      return ids.filter((id) => (k >= 0 ? id === `logro-${k}` : id.startsWith("logro-")));
    }
    default:
      return [];
  }
}

const marcada = (s: Status) => s === "false" || s === "partial";

type Cuenta = { total: number; falsa: number; dudosa: number };
const porTipo = new Map<string, Cuenta & { gravedad: string }>();
const veredictos = {
  motor: { veraz: {} as Record<string, number>, adornado: {} as Record<string, number>, falso: {} as Record<string, number> },
  perfil: { veraz: {} as Record<string, number>, adornado: {} as Record<string, number>, falso: {} as Record<string, number> },
};
let verazLimpios = 0;
let verazConFalsa = 0;
let lineasVeraz = 0;
let lineasVerazMarcadas = 0;
const marcadasVerazPorTipo = new Map<string, number>();
let sinPerfil = 0;

async function main() {
for (const cv of todos) {
  const resultado = verificar(cv.claims, null);
  const c: CandidatoPos = {
    id: cv.id,
    nombre: cv.claims.nombre,
    titular: cv.claims.titular,
    ciudad: cv.claims.ciudad,
    personaId: null,
    fuente: "ejemplo",
    fichero: null,
    estado: "listo",
    error: null,
    claims: cv.claims,
    resultado,
    texto: null,
    mentiras: null,
    autorizacion: "no",
    creado: "2026-12-12T00:00:00.000Z",
  };
  const { checks: evaluados } = await evaluarCv(cv.claims, { personaId: null });
  const base = perfilDe(c, pos, "Derporis", evaluados);
  if (!base) {
    sinPerfil++;
    continue;
  }
  const perfil = resolverDerivadas(base, cv.claims, resultado.hallazgos);
  const combinado = combinarResultado(resultado, perfil);
  veredictos.motor[cv.clase][resultado.veredicto] = (veredictos.motor[cv.clase][resultado.veredicto] ?? 0) + 1;
  veredictos.perfil[cv.clase][combinado.veredicto] = (veredictos.perfil[cv.clase][combinado.veredicto] ?? 0) + 1;

  // Claims a distortion touches; everything else in the CV is true.
  const tocadas = new Set<string>();
  for (const d of cv.distorsiones) {
    const ids = afectadas(d, perfil, cv.claims);
    ids.forEach((id) => tocadas.add(id));
    const cuenta = porTipo.get(d.tipo) ?? { total: 0, falsa: 0, dudosa: 0, gravedad: d.gravedad };
    cuenta.total++;
    const estados = ids.map((id) => perfil.checks[id].status);
    if (estados.includes("false")) cuenta.falsa++;
    else if (estados.includes("partial")) cuenta.dudosa++;
    porTipo.set(d.tipo, cuenta);
  }
  // False alarms: claims nobody distorted that the profile marks false or doubtful.
  const verdaderas = perfil.checkOrder.filter((id) => !id.startsWith("pub-") && !/-t\d+$/.test(id) && !tocadas.has(id));
  lineasVeraz += verdaderas.length;
  const malas = verdaderas.filter((id) => marcada(perfil.checks[id].status));
  lineasVerazMarcadas += malas.length;
  for (const id of malas) {
    const tipo = id.replace(/^e\d+-/, "e*-").replace(/-\d+$/, "-*");
    marcadasVerazPorTipo.set(tipo, (marcadasVerazPorTipo.get(tipo) ?? 0) + 1);
  }
  if (cv.clase === "veraz") {
    if (!malas.length) verazLimpios++;
    if (malas.some((id) => perfil.checks[id].status === "false")) verazConFalsa++;
  }
}

}


function informe() {
const n = (k: CvVerdad["clase"]) => todos.filter((x) => x.clase === k).length;
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "–");
const orden = ["mentira", "adorno", "inocua"];
const tipos = [...porTipo.entries()].sort((a, b) => orden.indexOf(a[1].gravedad) - orden.indexOf(b[1].gravedad) || b[1].total - a[1].total);

if (json) {
  console.log(
    JSON.stringify(
      {
        cvs: todos.length - sinPerfil,
        porTipo: Object.fromEntries(tipos),
        veraz: { total: n("veraz"), limpios: verazLimpios, conFalsa: verazConFalsa },
        lineasVerdaderas: { total: lineasVeraz, marcadas: lineasVerazMarcadas, porTipo: Object.fromEntries(marcadasVerazPorTipo) },
        veredictos,
      },
      null,
      2,
    ),
  );
} else {
  console.log(`Motor del perfil (reglas + registros de RR. HH. + alertas derivadas), sin agente ni clave. ${todos.length - sinPerfil} CV escritos.\n`);
  console.log("Distorsiones detectadas (la línea que tocan sale false o dudosa):");
  for (const [tipo, c] of tipos) {
    const detectada = c.falsa + c.dudosa;
    const nota = c.gravedad === "inocua" ? "  ← inocua: lo bueno es NO marcarla" : "";
    console.log(`  [${c.gravedad}] ${tipo}: ${detectada} de ${c.total} (${pct(detectada, c.total)}; ${c.falsa} false, ${c.dudosa} dudosas)${nota}`);
  }
  const mentiras = tipos.filter(([, c]) => c.gravedad === "mentira");
  const tm = mentiras.reduce((a, [, c]) => a + c.total, 0);
  const dm = mentiras.reduce((a, [, c]) => a + c.falsa + c.dudosa, 0);
  const fm = mentiras.reduce((a, [, c]) => a + c.falsa, 0);
  console.log(`\nMentiras: ${dm} de ${tm} detectadas (${pct(dm, tm)}), ${fm} como false (${pct(fm, tm)}).`);
  console.log(`\nFalsos positivos:`);
  console.log(`  CV veraces sin ninguna línea marcada: ${verazLimpios} de ${n("veraz")} (${pct(verazLimpios, n("veraz"))})`);
  console.log(`  CV veraces con alguna línea false: ${verazConFalsa} de ${n("veraz")}`);
  console.log(`  Líneas verdaderas marcadas (todos los CV): ${lineasVerazMarcadas} de ${lineasVeraz} (${pct(lineasVerazMarcadas, lineasVeraz)})`, Object.fromEntries(marcadasVerazPorTipo));
  console.log(`\nVeredicto global, motor antiguo → perfil completo:`);
  for (const k of ["veraz", "adornado", "falso"] as const) console.log(`  ${k} (${n(k)}):`, veredictos.motor[k], "→", veredictos.perfil[k]);
}
}

main().then(informe).catch((e) => {
  console.error(e);
  process.exit(1);
});

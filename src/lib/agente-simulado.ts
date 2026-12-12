// A simulated run of the verification agent, for when the real one can't start here (not set up, or
// the API refuses it). It goes over the claims still open the way the agent does (a Nova search, the
// profile, a web search, the company's site) on a clock, so the flow and the live line can be shown.
// It never invents evidence: every claim ends as "unverified" with no source, so the profile doesn't
// change, and everything it shows is marked as simulated. Pure: the same start and time give the same run.
import type { Perfil } from "@/app/candidate-profile/data";
import type { EstadoAgente, ResultadoLinea } from "./agente";
import type { PasoAgente, ProgresoLinea } from "./agente-progreso";

/** Time between two steps, and before the first claim. */
const PASO_MS = 1800;
const ARRANQUE_MS = 2500;
const MAX_LINEAS = 5;

/** The claims the agent would get: open ones, critical first, at most a few. */
export function lineasSimuladas(perfil: Perfil): string[] {
  const abiertas = perfil.checkOrder.filter((id) => !id.startsWith("pub-") && ["partial", "unverified"].includes(perfil.checks[id].status));
  return [...abiertas.filter((id) => perfil.checks[id].critical), ...abiertas.filter((id) => !perfil.checks[id].critical)].slice(0, MAX_LINEAS);
}

function pasosDe(perfil: Perfil, id: string): Omit<PasoAgente, "en">[] {
  const ch = perfil.checks[id];
  const nombre = perfil.candidate.name;
  const donde = perfil.itemLabel[perfil.checkItem[id]] ?? "";
  return [
    { tipo: "nota", texto: `Started: ${ch.label}` },
    { tipo: "nova", texto: `Nova: ran a Nova search · ${nombre}${donde ? ` ${donde}` : ""}` },
    { tipo: "nova", texto: `Nova: read the history on a Nova profile · ${nombre}` },
    { tipo: "web", texto: `Searched the web: "${nombre} ${donde} ${ch.claimed}"`.replace(/\s+/g, " ") },
    { tipo: "pagina", texto: `Opened ${donde ? `${donde}'s website` : "a public page"}` },
    { tipo: "nota", texto: "Finished: unverified (simulated run, no source)" },
  ];
}

export function agenteSimulado(perfil: Perfil, inicio: string, ahora: number): EstadoAgente {
  const ids = lineasSimuladas(perfil);
  const t0 = new Date(inicio).getTime();
  const pasado = ahora - t0;
  const lineas: Record<string, ProgresoLinea> = {};
  const actividad: PasoAgente[] = [];
  let actual: string[] = [];
  let llamadas = 0;
  let fin = ARRANQUE_MS;

  ids.forEach((id) => {
    const pasos = pasosDe(perfil, id);
    const hechos: PasoAgente[] = [];
    pasos.forEach((p, k) => {
      const en = fin + k * PASO_MS;
      if (en > pasado) return;
      const paso = { ...p, en: new Date(t0 + en).toISOString() };
      hechos.push(paso);
      actividad.push(paso);
      if (p.tipo !== "nota") llamadas++;
    });
    const hecha = hechos.length === pasos.length;
    if (hechos.length && !hecha) actual = [id];
    lineas[id] = { estado: hecha ? "hecha" : hechos.length ? "revisando" : "esperando", pasos: hechos, ...(hecha ? { veredicto: "unverified" as const } : {}) };
    fin += pasos.length * PASO_MS;
  });

  const listo = pasado >= fin;
  const resultados: ResultadoLinea[] = listo
    ? ids.map((id) => ({ id, status: "unverified", found: null, confidence: 0, method: ["Simulated run: no search was made."], sources: [] }))
    : [];
  return {
    sesion: null,
    estado: listo ? "listo" : "corriendo",
    lineas: ids,
    resultados,
    creado: inicio,
    ...(listo ? { terminado: new Date(t0 + fin).toISOString() } : {}),
    simulado: true,
    progreso: {
      lineas,
      actividad: actividad.slice(-60),
      actual,
      llamadas,
      errores: 0,
      limitado: 0,
      actualizado: new Date(ahora).toISOString(),
    },
  };
}

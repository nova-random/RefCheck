// What to validate first: crosses the position's requirements with the check result of each CV.
// Pure and dataset-free, so it runs in the browser.
import type { CandidatoPos, Requisito } from "./posiciones";
import type { ClaimedStage, Referente, ResultadoCheck } from "./types";

export type EstadoRequisito = "confirmado" | "por_confirmar" | "en_duda" | "sin_respaldo";

export interface Cobertura {
  requisito: Requisito;
  estado: EstadoRequisito;
  /** Indexes of the claimed stages that back the requirement. */
  etapas: number[];
  mesesDeclarados: number;
  mesesConfirmados: number;
  motivo: string;
  /** Warmest person who can confirm the stage that matters. */
  referente: Referente | null;
}

export interface Prioridad {
  nivel: "alta" | "media" | "baja" | "sin_comprobar";
  puntos: number;
  titular: string;
  siguiente: string;
  coberturas: Cobertura[];
}

const HOY = 2026 * 12 + 11; // 2026-12

function meses(ym: string | null | undefined): number | null {
  const m = ym ? /^(\d{4})-(\d{2})$/.exec(ym.trim()) : null;
  return m ? Number(m[1]) * 12 + Number(m[2]) - 1 : null;
}

const normalizar = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9+#.]+/g, " ")
    .trim();

function duracion(e: ClaimedStage): number {
  const a = meses(e.inicio);
  if (a === null) return 0;
  return Math.max(0, (meses(e.fin) ?? HOY) - a + 1);
}

function respalda(e: ClaimedStage, r: Requisito): boolean {
  const texto = ` ${normalizar(`${e.puesto} ${e.descripcion ?? ""} ${e.empresa}`)} `;
  return r.palabras.some((p) => {
    const k = normalizar(p);
    return k.length > 0 && texto.includes(` ${k} `);
  });
}

const anos = (m: number) => {
  const a = Math.round((m / 12) * 10) / 10;
  return `${a.toString().replace(".", ",")} ${a === 1 ? "año" : "años"}`;
};

const ORDEN_VIA = { directa: 0, dos_saltos: 1, sin_camino: 2 } as const;

export function cobertura(r: Requisito, claims: { experiencias: ClaimedStage[] }, res: ResultadoCheck): Cobertura {
  const etapas = claims.experiencias.map((_, i) => i).filter((i) => respalda(claims.experiencias[i], r));
  const mala = (i: number) =>
    res.etapas[i]?.estado === "contradicha" || res.hallazgos.some((h) => h.etapa === i && h.nivel === "alerta");
  const buena = (i: number) => res.etapas[i]?.estado === "confirmada" && !mala(i);

  const dur = (i: number) => duracion(claims.experiencias[i]);
  const mesesDeclarados = etapas.reduce((s, i) => s + dur(i), 0);
  const mesesConfirmados = etapas.filter(buena).reduce((s, i) => s + dur(i), 0);
  const mesesSinDudas = etapas.filter((i) => !mala(i)).reduce((s, i) => s + dur(i), 0);
  const necesita = r.anos_minimos ? r.anos_minimos * 12 : 1;

  const pendientes = etapas.filter((i) => !buena(i));
  const referente =
    res.referentes
      .filter((x) => pendientes.includes(x.etapa))
      .sort((a, b) => ORDEN_VIA[a.via] - ORDEN_VIA[b.via])[0] ?? null;

  const base = { requisito: r, etapas, mesesDeclarados, mesesConfirmados, referente };
  const pide = r.anos_minimos ? ` (pide ${r.anos_minimos})` : "";

  if (etapas.length === 0)
    return { ...base, estado: "sin_respaldo", motivo: "Ninguna etapa del CV lo menciona" };
  if (mesesConfirmados >= necesita)
    return {
      ...base,
      estado: "confirmado",
      motivo: r.anos_minimos ? `${anos(mesesConfirmados)} confirmados en la red` : "Confirmado en la red",
    };
  if (etapas.some(mala) && mesesSinDudas < necesita)
    return {
      ...base,
      estado: "en_duda",
      motivo: r.anos_minimos
        ? `Declara ${anos(mesesDeclarados)}${pide}, pero se apoya en etapas que no cuadran`
        : "Se apoya en una etapa que no cuadra con la red",
    };
  if (mesesDeclarados >= necesita)
    return {
      ...base,
      estado: "por_confirmar",
      motivo: r.anos_minimos
        ? `Declara ${anos(mesesDeclarados)}${pide}; confirmados ${anos(mesesConfirmados)}`
        : "Lo declara, pero la red aún no lo confirma",
    };
  return { ...base, estado: "sin_respaldo", motivo: `Declara ${anos(mesesDeclarados)}${pide}` };
}

/** How much each state pushes a CV up the validation queue. A requirement the CV does not even claim is a fit
 * question for the recruiter, not something to validate, so it adds nothing. */
const PESO: Record<EstadoRequisito, number> = { en_duda: 3, por_confirmar: 2, sin_respaldo: 0, confirmado: 0 };

export function prioridad(c: CandidatoPos, requisitos: Requisito[]): Prioridad {
  if (c.estado !== "listo" || !c.claims || !c.resultado)
    return {
      nivel: "sin_comprobar",
      puntos: 100,
      titular: c.estado === "error" ? "No se ha podido comprobar" : "Sin comprobar",
      siguiente: c.estado === "error" ? "Pega el texto del CV" : "Comprobar el CV",
      coberturas: [],
    };

  const res = c.resultado;
  const coberturas = requisitos.map((r) => cobertura(r, c.claims!, res));
  const puntos =
    coberturas.reduce((s, x) => s + PESO[x.estado] * (x.requisito.critico ? 3 : 1), 0) +
    (res.veredicto === "Alto riesgo" ? 6 : res.veredicto === "Revisar" ? 3 : 0);

  // The requirement to clear first: critical before nice-to-have, doubtful before unconfirmed.
  const foco = [...coberturas]
    .filter((x) => x.estado === "en_duda" || x.estado === "por_confirmar")
    .sort(
      (a, b) =>
        Number(b.requisito.critico) - Number(a.requisito.critico) || PESO[b.estado] - PESO[a.estado],
    )[0];
  const serios = res.hallazgos.filter((h) => h.nivel === "alerta" || h.nivel === "aviso");
  serios.sort((a, b) => Number(b.nivel === "alerta") - Number(a.nivel === "alerta"));
  const peor = serios[0];
  const refDe = (etapa: number | null) =>
    res.referentes
      .filter((x) => x.etapa === etapa)
      .sort((a, b) => ORDEN_VIA[a.via] - ORDEN_VIA[b.via])[0] ?? null;

  const criticoEnDuda = coberturas.some((x) => x.requisito.critico && x.estado === "en_duda");
  const nivel: Prioridad["nivel"] =
    criticoEnDuda || res.veredicto === "Alto riesgo" || puntos >= 12 ? "alta" : puntos >= 4 ? "media" : "baja";

  let titular: string;
  if (foco) titular = `${foco.requisito.texto}: ${foco.motivo.charAt(0).toLowerCase()}${foco.motivo.slice(1)}`;
  else if (peor) titular = peor.titulo;
  else if (requisitos.length && coberturas.every((x) => x.estado === "confirmado"))
    titular = "Todo lo que pide la posición está confirmado";
  else titular = "Todo cuadra con la red";

  // Whom to ask: about the requirement in focus, else about the worst finding someone can confirm.
  const ref = foco ? foco.referente : (serios.map((h) => refDe(h.etapa)).find(Boolean) ?? null);
  const etapa = ref ? c.claims.experiencias[ref.etapa] : null;
  const siguiente =
    nivel === "baja"
      ? "Puede pasar a entrevista"
      : ref && etapa
        ? `Pregunta a ${ref.nombre}: coincidió con ${c.nombre.split(" ")[0]} en ${etapa.empresa} (${ref.coincidencia})`
        : foco || peor
          ? "Pregúntalo en la entrevista: nadie de la red puede confirmarlo"
          : "Revisa el check completo";

  return { nivel, puntos, titular, siguiente, coberturas };
}

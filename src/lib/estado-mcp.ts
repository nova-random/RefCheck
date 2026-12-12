// The validation status the MCP server hands to the chat view (lib/mcp-vista.ts) as structuredContent: one job's
// candidates at a glance, or one candidate in detail. Plain data, already worded in English, so the view only lays
// it out. The referees' answer links stay out: they are theirs, and this travels to another app.
import type { FilaCandidato } from "./dashboard";
import { COBERTURA, nombreLinea, periodo, PRIORIDAD, VEREDICTO } from "./informe-texto";
import type { Clasificacion, ContactoRef } from "./referentes";
import type { EtapaResultado } from "./types";

export type Nivel = FilaCandidato["prioridad"]["nivel"];
export type Tono = "ok" | "review" | "risk" | "none" | "accent";

export interface Chip {
  texto: string;
  tono: Tono;
}

export interface ResumenCandidato {
  job_id: string;
  candidate_id: string;
  nombre: string;
  titular: string | null;
  prioridad: Chip & { nivel: Nivel };
  veredicto: (Chip & { puntuacion: number }) | null;
  /** "Checking the CV…" while it runs; null once checked. */
  comprobacion: string | null;
  /** The CV's job stages by what the records say. */
  lineas: { confirmadas: number; porConfirmar: number; contradichas: number };
  requisitos: { confirmados: number; total: number };
  agente: Chip | null;
  referencias: { pedidas: number; enviadas: number; respondidas: number; contradicen: number };
  siguiente: string;
  simulado: boolean;
  enlace: string;
}

export interface EstadoPuesto {
  vista: "puesto";
  puesto: { id: string; titulo: string; lugar: string | null; enlace: string };
  cifras: { candidatos: number; comprobados: number; porNivel: Record<Nivel, number> };
  candidatos: ResumenCandidato[];
}

export interface EstadoCandidato {
  vista: "candidato";
  puesto: { id: string; titulo: string; enlace: string };
  candidato: ResumenCandidato & { ciudad: string | null; titularPrioridad: string; pdf: string };
  lineas: { periodo: string; puesto: string; empresa: string; estado: Chip; quien: number }[];
  requisitos: { texto: string; critico: boolean; estado: Chip; motivo: string }[];
  agente: { estado: Chip; detalle: string; resultados: { linea: string; estado: Chip; encontrado: string | null }[] } | null;
  referentes: {
    nombre: string;
    empresa: string;
    estado: Chip;
    correo: string;
    respuestas: { afirmacion: string; estado: Chip; cita: string | null }[];
  }[];
}

const TONO_NIVEL: Record<Nivel, Tono> = { alta: "risk", media: "review", baja: "ok", sin_comprobar: "none" };
const TONO_VEREDICTO = { Consistente: "ok", Revisar: "review", "Alto riesgo": "risk" } as const;
const LINEA: Record<EtapaResultado["estado"], Chip> = {
  confirmada: { texto: "Confirmed", tono: "ok" },
  corroborable: { texto: "Someone can confirm", tono: "accent" },
  no_verificable: { texto: "Couldn't verify", tono: "none" },
  contradicha: { texto: "Contradicted", tono: "risk" },
};
const TONO_COBERTURA = { confirmado: "ok", por_confirmar: "accent", en_duda: "review", sin_respaldo: "risk" } as const;
const RESPUESTA: Record<Clasificacion, Chip> = {
  confirma: { texto: "Confirms", tono: "ok" },
  matiza: { texto: "Qualifies", tono: "review" },
  contradice: { texto: "Contradicts", tono: "risk" },
  no_sabe: { texto: "Doesn't know", tono: "none" },
};
const AGENTE = {
  en_cola: { texto: "Agent waiting", tono: "none" },
  corriendo: { texto: "Agent running", tono: "accent" },
  listo: { texto: "Agent done", tono: "ok" },
  error: { texto: "Agent failed", tono: "risk" },
} as const satisfies Record<string, Chip>;
const RESULTADO = {
  verified: { texto: "Verified", tono: "ok" },
  partial: { texto: "Partly verified", tono: "review" },
  unverified: { texto: "Couldn't verify", tono: "none" },
  false: { texto: "False", tono: "risk" },
} as const satisfies Record<string, Chip>;

const fecha = (iso: string | undefined) => (iso ? iso.slice(0, 16).replace("T", " ") : "");

function resumen(f: FilaCandidato, enlace: (ruta: string) => string): ResumenCandidato {
  const { c, p } = f;
  const r = c.resultado;
  const etapas = r?.etapas ?? [];
  const cts = c.referentes ?? [];
  const respuestas = cts.flatMap((ct) => ct.preguntas.flatMap((q) => (q.respuesta ? [q.respuesta.clasificacion] : [])));
  const a = c.agente;
  return {
    job_id: p.id,
    candidate_id: c.id,
    nombre: c.nombre,
    titular: c.titular,
    prioridad: { nivel: f.prioridad.nivel, texto: PRIORIDAD[f.prioridad.nivel], tono: TONO_NIVEL[f.prioridad.nivel] },
    veredicto: r ? { texto: VEREDICTO[r.veredicto], tono: TONO_VEREDICTO[r.veredicto], puntuacion: r.puntuacion } : null,
    comprobacion: r ? null : c.estado === "error" ? "The check failed" : c.estado === "comprobando" ? "Checking the CV…" : "Not checked yet",
    lineas: {
      confirmadas: etapas.filter((e) => e.estado === "confirmada").length,
      porConfirmar: f.lineasPendientes,
      contradichas: f.lineasContradichas,
    },
    requisitos: { confirmados: f.prioridad.coberturas.filter((x) => x.estado === "confirmado").length, total: f.prioridad.coberturas.length },
    agente: a ? { ...AGENTE[a.estado], texto: `${AGENTE[a.estado].texto} · ${(a.resultados ?? []).length}/${a.lineas.length}` } : null,
    referencias: {
      pedidas: cts.filter((ct) => ct.estado !== "borrador").length,
      enviadas: cts.filter((ct) => ct.envio?.estado === "enviado").length,
      respondidas: cts.filter((ct) => ct.estado === "respondido").length,
      contradicen: respuestas.filter((x) => x === "contradice").length,
    },
    siguiente: f.prioridad.siguiente,
    simulado: f.simulado,
    enlace: enlace(`/positions/${p.id}/candidates/${c.id}`),
  };
}

export function estadoPuesto(filas: FilaCandidato[], enlace: (ruta: string) => string): EstadoPuesto {
  const p = filas[0].p;
  const porNivel: Record<Nivel, number> = { alta: 0, media: 0, baja: 0, sin_comprobar: 0 };
  for (const f of filas) porNivel[f.prioridad.nivel]++;
  return {
    vista: "puesto",
    puesto: { id: p.id, titulo: p.titulo, lugar: [p.departamento, p.ubicacion].filter(Boolean).join(" · ") || null, enlace: enlace(`/positions/${p.id}`) },
    cifras: { candidatos: filas.length, comprobados: filas.filter((f) => f.c.resultado).length, porNivel },
    candidatos: filas.map((f) => resumen(f, enlace)),
  };
}

function correo(ct: ContactoRef): string {
  const e = ct.envio;
  if (!e) return ct.estado === "borrador" ? "Draft, not sent" : "Email not sent yet";
  if (e.estado === "esperando_email") return "Waiting for their address";
  if (e.estado === "en_bandeja") return "Kept in the outbox, not sent";
  if (e.estado === "fallido") return `Email failed${e.error ? `: ${e.error}` : ""}`;
  return `Emailed ${fecha(e.en)} to ${e.a}`;
}

export function estadoCandidato(f: FilaCandidato, enlace: (ruta: string) => string, pdf: string): EstadoCandidato {
  const { c, p } = f;
  const r = c.resultado;
  const estado = new Map((r?.etapas ?? []).map((e) => [e.etapa, e]));
  const a = c.agente;
  return {
    vista: "candidato",
    puesto: { id: p.id, titulo: p.titulo, enlace: enlace(`/positions/${p.id}`) },
    candidato: { ...resumen(f, enlace), ciudad: c.ciudad, titularPrioridad: f.prioridad.titular, pdf: enlace(pdf) },
    lineas: (c.claims?.experiencias ?? []).map((e, i) => {
      const s = estado.get(i);
      return {
        periodo: periodo(e),
        puesto: e.puesto,
        empresa: e.empresa,
        estado: s ? LINEA[s.estado] : r ? LINEA.no_verificable : { texto: "Not checked", tono: "none" },
        quien: s?.referentes ?? 0,
      };
    }),
    requisitos: f.prioridad.coberturas.map((x) => ({
      texto: x.requisito.texto,
      critico: x.requisito.critico,
      estado: { texto: COBERTURA[x.estado], tono: TONO_COBERTURA[x.estado] },
      motivo: x.motivo,
    })),
    agente: a
      ? {
          estado: AGENTE[a.estado],
          detalle: `${(a.resultados ?? []).length} of ${a.lineas.length} open claims checked${a.estado === "error" && a.error ? ` · ${a.error}` : ""}`,
          resultados: (a.resultados ?? []).map((x) => ({ linea: nombreLinea(x.id, c.claims), estado: RESULTADO[x.status], encontrado: x.found || null })),
        }
      : null,
    referentes: (c.referentes ?? []).map((ct) => ({
      nombre: ct.referente.nombre,
      empresa: ct.empresa,
      estado:
        ct.estado === "respondido"
          ? { texto: "Answered", tono: "ok" }
          : ct.estado === "enviado"
            ? { texto: "Waiting for answer", tono: "accent" }
            : { texto: "Draft", tono: "none" },
      correo: correo(ct),
      respuestas: ct.preguntas.map((q) => ({
        afirmacion: q.afirmacion,
        estado: q.respuesta ? RESPUESTA[q.respuesta.clasificacion] : { texto: "No answer yet", tono: "none" },
        cita: q.respuesta?.cita || null,
      })),
    })),
  };
}

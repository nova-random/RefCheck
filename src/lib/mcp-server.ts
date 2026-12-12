// The Fast check MCP server: what a recruiter can ask any AI assistant that speaks MCP about their own jobs and
// candidates. Read-only over the company's data, plus check_cv, which checks a CV without saving it.
// Every tool reads through the same store as the web app, with the session of the key's owner (see
// app/api/mcp/route.ts), so RLS keeps each company's data apart. Replies are short plain text with links
// back to the app; identifiers in them (job_id, candidate_id) feed the next call.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { verificar } from "./checks";
import { extraerClaims, hayClave } from "./claude";
import { alertas, cifras, filasCandidatos, NOMBRE_HALLAZGO, type FilaCandidato } from "./dashboard";
import { posicionSimulada } from "./positions";
import type { Prioridad } from "./priority";
import { listar } from "./store";
import type { ClaimedStage, EtapaResultado, Hallazgo, Referente, ResultadoCheck } from "./types";

const PRIORIDAD: Record<Prioridad["nivel"], string> = {
  alta: "Validate first",
  media: "Validate",
  baja: "Ready",
  sin_comprobar: "Not checked",
};
const ORDEN_NIVEL = { alta: 0, media: 1, sin_comprobar: 2, baja: 3 } as const;
const VEREDICTO: Record<ResultadoCheck["veredicto"], string> = { Consistente: "Consistent", Revisar: "Review", "Alto riesgo": "High risk" };
const LINEA: Record<EtapaResultado["estado"], string> = {
  confirmada: "Confirmed by the network",
  corroborable: "Not in the records, but someone can confirm it",
  no_verificable: "Couldn't verify",
  contradicha: "Contradicted by the records",
};
const COBERTURA = { confirmado: "Confirmed", por_confirmar: "Someone can confirm", en_duda: "In doubt", sin_respaldo: "Not backed" } as const;
const VIA: Record<Referente["via"], string> = { directa: "direct contact", dos_saltos: "two hops away", sin_camino: "in the network, no path" };
const ESTADOS = {
  validate_first: (f: FilaCandidato) => f.prioridad.nivel === "alta",
  validate: (f: FilaCandidato) => f.prioridad.nivel === "media",
  ready: (f: FilaCandidato) => f.prioridad.nivel === "baja",
  not_checked: (f: FilaCandidato) => f.prioridad.nivel === "sin_comprobar",
  high_risk: (f: FilaCandidato) => f.c.resultado?.veredicto === "Alto riesgo",
  pending_lines: (f: FilaCandidato) => f.lineasPendientes + f.lineasContradichas > 0,
} as const;

const texto = (t: string) => ({ content: [{ type: "text" as const, text: t }] });
const error = (t: string) => ({ content: [{ type: "text" as const, text: t }], isError: true });
const periodo = (e: ClaimedStage) => `${e.inicio || "?"} – ${e.fin ?? "now"}`;
/** Ends a sentence with a full stop when it has none. */
const frase = (s: string) => (/[.!?]$/.test(s.trim()) ? s.trim() : `${s.trim()}.`);
const normal = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

async function filasOrdenadas() {
  const posiciones = await listar();
  const filas = filasCandidatos(posiciones).sort(
    (a, b) => ORDEN_NIVEL[a.prioridad.nivel] - ORDEN_NIVEL[b.prioridad.nivel] || b.prioridad.puntos - a.prioridad.puntos,
  );
  return { posiciones, filas };
}

function hallazgosTexto(hs: Hallazgo[], exp: ClaimedStage[]) {
  const serios = hs.filter((h) => h.nivel === "alerta" || h.nivel === "aviso");
  if (!serios.length) return ["- Nothing flagged: every line checked matches the records."];
  return serios.map((h) => {
    const donde = h.etapa !== null && exp[h.etapa] ? ` (${exp[h.etapa].puesto} at ${exp[h.etapa].empresa})` : "";
    return `- [${h.nivel === "alerta" ? "serious" : "warning"}] ${NOMBRE_HALLAZGO[h.codigo] ?? h.titulo}${donde}: ${h.detalle}`;
  });
}

function lineasTexto(exp: ClaimedStage[], r: ResultadoCheck | null) {
  const estado = new Map((r?.etapas ?? []).map((e) => [e.etapa, e]));
  return exp.map((e, i) => {
    const s = estado.get(i);
    const quien = s?.referentes ? `, ${s.referentes} ${s.referentes === 1 ? "person" : "people"} can confirm` : "";
    return `- ${periodo(e)} · ${e.puesto} at ${e.empresa}: ${s ? LINEA[s.estado] : r ? LINEA.no_verificable : "not checked yet"}${quien}`;
  });
}

function referentesTexto(rs: Referente[], max = 5) {
  if (!rs.length) return ["- Nobody in the network overlapped with them."];
  return rs.slice(0, max).map((r) => `- ${r.nombre}, ${r.rol_actual} at ${r.empresa}: overlapped ${r.coincidencia}; ${VIA[r.via]} (${r.detalle_via})`);
}

export function crearServidor({ origen }: { origen: string }) {
  const server = new McpServer(
    { name: "fast-check", title: "Fast check", version: "1.0.0" },
    {
      instructions:
        "Fast check verifies candidates' CVs line by line against a professional network: which jobs the records confirm, which they contradict, and who could confirm the rest. Start with get_overview or list_candidates; use get_candidate for one person's detail. Data marked 'simulated' is sample data for the demo. Never present a candidate as lying: say what the records show and suggest asking the person or a referee.",
    },
  );
  const enlace = (ruta: string) => `${origen}${ruta}`;
  const leer = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } as const;

  server.registerTool(
    "get_overview",
    {
      title: "Hiring overview",
      description: "What is validated across the company's candidates and what needs someone now: counts, alerts and each job's state.",
      annotations: leer,
    },
    async () => {
      const { posiciones, filas } = await filasOrdenadas();
      if (!posiciones.length) return texto("No jobs yet. Import them in the app: " + enlace("/import"));
      const c = cifras(posiciones, filas);
      const a = alertas(posiciones, filas).slice(0, 8);
      return texto(
        [
          `${posiciones.length} jobs · ${c.candidatos} candidates · ${c.comprobados} CVs checked · ${c.validarPrimero} to validate first (${c.altoRiesgo} high risk)`,
          `Requirements validated: ${c.requisitosValidados} of ${c.requisitos} across checked CVs.`,
          "",
          "Needs attention:",
          ...(a.length ? a.map((x) => `- ${x.titulo}: ${x.detalle} → ${enlace(x.href)}`) : ["- Nothing right now."]),
          "",
          "Jobs:",
          ...posiciones.map((p) => {
            const fs = filas.filter((f) => f.p.id === p.id);
            const primero = fs.filter((f) => f.prioridad.nivel === "alta").length;
            return `- ${p.titulo} (job_id ${p.id}): ${fs.length} candidates, ${fs.filter((f) => f.c.resultado).length} checked${primero ? `, ${primero} to validate first` : ""}${posicionSimulada(p) ? " · simulated" : ""}`;
          }),
          "",
          `Open the dashboard: ${enlace("/")}`,
        ].join("\n"),
      );
    },
  );

  server.registerTool(
    "list_jobs",
    {
      title: "List jobs",
      description: "The company's open positions with their requirements and how many candidates each has.",
      annotations: leer,
    },
    async () => {
      const { posiciones, filas } = await filasOrdenadas();
      if (!posiciones.length) return texto("No jobs yet. Import them in the app: " + enlace("/import"));
      return texto(
        posiciones
          .map((p) => {
            const fs = filas.filter((f) => f.p.id === p.id);
            const lugar = [p.departamento, p.ubicacion].filter(Boolean).join(" · ");
            const reqs = p.requisitos.map((r) => `${r.critico ? "must" : "nice"}: ${r.texto}`).join("; ");
            return [
              `${p.titulo} (job_id ${p.id})${lugar ? ` — ${lugar}` : ""}${posicionSimulada(p) ? " · simulated" : ""}`,
              `  ${fs.length} candidates, ${fs.filter((f) => f.c.resultado).length} checked, ${fs.filter((f) => f.prioridad.nivel === "alta").length} to validate first`,
              reqs ? `  Requirements: ${reqs}` : "  No requirements read yet.",
              `  ${enlace(`/positions/${p.id}`)}`,
            ].join("\n");
          })
          .join("\n\n"),
      );
    },
  );

  server.registerTool(
    "list_candidates",
    {
      title: "List candidates",
      description:
        "Candidates across all jobs, the ones to validate first on top. Filter by job, by status or by name/role/city. Each row has the ids get_candidate needs.",
      inputSchema: {
        job_id: z.string().optional().describe("Only this job's candidates (job_id from list_jobs)."),
        status: z
          .enum(["validate_first", "validate", "ready", "not_checked", "high_risk", "pending_lines"])
          .optional()
          .describe("validate_first: the CV has something important to settle; pending_lines: CV lines nobody has confirmed yet."),
        query: z.string().optional().describe("Text to look for in the name, headline or city."),
      },
      annotations: leer,
    },
    async ({ job_id, status, query }) => {
      let { filas } = await filasOrdenadas();
      if (job_id) filas = filas.filter((f) => f.p.id === job_id);
      if (status) filas = filas.filter(ESTADOS[status]);
      if (query?.trim()) {
        const q = normal(query.trim());
        filas = filas.filter((f) => normal([f.c.nombre, f.c.titular, f.c.ciudad, f.p.titulo].filter(Boolean).join(" ")).includes(q));
      }
      if (!filas.length) return texto("No candidates match.");
      return texto(
        [
          `${filas.length} ${filas.length === 1 ? "candidate" : "candidates"}:`,
          ...filas.map((f) => {
            const v = f.c.resultado ? VEREDICTO[f.c.resultado.veredicto] : "not checked";
            const lineas = f.c.resultado ? ` · ${f.lineasPendientes} lines pending, ${f.lineasContradichas} contradicted` : "";
            return `- ${f.c.nombre} (job_id ${f.p.id}, candidate_id ${f.c.id}) · ${f.p.titulo} · ${PRIORIDAD[f.prioridad.nivel]} · verdict: ${v}${lineas} · next: ${f.prioridad.siguiente}${f.simulado ? " · simulated" : ""}`;
          }),
        ].join("\n"),
      );
    },
  );

  server.registerTool(
    "get_candidate",
    {
      title: "Candidate detail",
      description:
        "One candidate's CV checked line by line: each job and what the records say, what the check flagged, each requirement of the job and how well it is backed, and who in the network could confirm it.",
      inputSchema: {
        job_id: z.string().describe("job_id from list_candidates or list_jobs."),
        candidate_id: z.string().describe("candidate_id from list_candidates."),
      },
      annotations: leer,
    },
    async ({ job_id, candidate_id }) => {
      const { filas } = await filasOrdenadas();
      const f = filas.find((x) => x.p.id === job_id && x.c.id === candidate_id);
      if (!f) return error("No candidate with those ids. Call list_candidates to get them.");
      const { c, p } = f;
      const r = c.resultado;
      const exp = c.claims?.experiencias ?? [];
      const partes = [
        `${c.nombre}${c.titular ? `, ${c.titular}` : ""}${c.ciudad ? ` (${c.ciudad})` : ""} — candidate for ${p.titulo}${f.simulado ? " · simulated sample" : ""}`,
        r ? `Verdict: ${VEREDICTO[r.veredicto]} · consistency score ${r.puntuacion}/100` : `Not checked yet (${c.estado}).`,
        `Priority: ${PRIORIDAD[f.prioridad.nivel]} — ${f.prioridad.titular}. Next step: ${f.prioridad.siguiente}.`,
        "",
        "CV lines:",
        ...(exp.length ? lineasTexto(exp, r) : ["- No jobs read from the CV."]),
      ];
      if (r) partes.push("", "What the check flagged:", ...hallazgosTexto(r.hallazgos, exp));
      if (f.prioridad.coberturas.length)
        partes.push(
          "",
          "Job requirements:",
          ...f.prioridad.coberturas.map(
            (x) =>
              `- ${x.requisito.critico ? "[must] " : ""}${x.requisito.texto}: ${COBERTURA[x.estado]} — ${frase(x.motivo)}${x.referente ? ` Who can confirm: ${x.referente.nombre} (${VIA[x.referente.via]}).` : ""}`,
          ),
        );
      if (r) partes.push("", "People in the network who overlapped with them:", ...referentesTexto(r.referentes));
      const contactos = c.referentes ?? [];
      partes.push(
        "",
        `Consent to contact referees: ${c.autorizacion === "si" ? "given" : c.autorizacion === "pedida" ? "asked, waiting" : "not asked"}.`,
        ...(contactos.length
          ? contactos.map((x) => `- Reference request to ${x.referente.nombre}: ${x.estado === "borrador" ? "draft, waiting for approval" : x.estado === "enviado" ? "sent" : "answered"}${x.respuesta ? ` — "${x.respuesta.texto.slice(0, 280)}"` : ""}`)
          : []),
        "",
        `Open in Fast check: ${enlace(`/positions/${p.id}/candidates/${c.id}`)}`,
      );
      return texto(partes.join("\n"));
    },
  );

  server.registerTool(
    "check_cv",
    {
      title: "Check a CV",
      description:
        "Check a CV that isn't in Fast check yet: reads the jobs from the text and compares each one with the network's records. Returns the verdict, each line's status, what was flagged and who could confirm. Nothing is saved.",
      inputSchema: {
        cv_text: z.string().min(80).describe("The CV as plain text, with each job's company, title and dates."),
      },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async ({ cv_text }) => {
      if (!hayClave()) return error("This server has no Anthropic API key, so it can't read a CV. Use the app's sample CVs instead.");
      const claims = await extraerClaims({ texto: cv_text });
      const r = verificar(claims, null);
      return texto(
        [
          `${claims.nombre}${claims.titular ? `, ${claims.titular}` : ""}`,
          `Verdict: ${VEREDICTO[r.veredicto]} · consistency score ${r.puntuacion}/100${r.candidato ? ` · matched to ${r.candidato.nombre} in the network (${r.candidato.metodo})` : " · not found in the network"}`,
          "",
          "CV lines:",
          ...lineasTexto(claims.experiencias, r),
          "",
          "What the check flagged:",
          ...hallazgosTexto(r.hallazgos, claims.experiencias),
          "",
          "Who could confirm:",
          ...referentesTexto(r.referentes),
          "",
          `To keep it, add the CV to a job in Fast check: ${enlace("/positions")}`,
        ].join("\n"),
      );
    },
  );

  return server;
}

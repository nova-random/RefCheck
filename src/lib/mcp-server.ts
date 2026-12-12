// The Fast check MCP server: what a recruiter can ask any AI assistant that speaks MCP about their own jobs and
// candidates. It reads the company's data, checks a CV without saving it (check_cv), and adds a CV to a job
// (add_candidate, the same path as uploading it in the app). Nothing can be deleted or sent from here.
// Every tool reads through the same store as the web app, with the session of the key's owner (see
// app/api/mcp/route.ts), so RLS keeps each company's data apart. Replies are short plain text with links
// back to the app; identifiers in them (job_id, candidate_id) feed the next call.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { POST as subirCandidato } from "@/app/api/positions/[id]/candidates/route";
import { verificar } from "./checks";
import { extraerClaims, hayClave } from "./claude";
import { alertas, cifras, filasCandidatos, NOMBRE_HALLAZGO, type FilaCandidato } from "./dashboard";
import { posicionSimulada } from "./positions";
import type { Prioridad } from "./priority";
import { listar } from "./store";
import type { CandidatoPos } from "./positions";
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
const COBERTURA = { confirmado: "Confirmed", por_confirmar: "To confirm", en_duda: "In doubt", sin_respaldo: "Not backed" } as const;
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
        [
          "Fast check verifies candidates' CVs line by line against a professional network: which jobs the records confirm, which they contradict, and who could confirm the rest.",
          "",
          "Questions about hiring: start with get_overview or list_candidates; use get_candidate for one person's detail.",
          "",
          "When the user gives you CVs to evaluate (files or pasted text), add them to a job so they stay in Fast check:",
          "1. Call list_jobs and, for each CV, propose the job that fits it best (title and requirements), with a one-line reason. If none fits, say so.",
          "2. Wait for the user to confirm the job (or pick another) before adding anything. One confirmation can cover several CVs.",
          "3. Call add_candidate once per CV with that job_id. Pass the CV as text when you can read it; pass the PDF as base64 only if you have the file but can't read it.",
          "4. Report each result: verdict, what the records confirm or contradict, which must-have requirements are in doubt, and who could confirm. Close with the candidate's link.",
          "Use check_cv instead only if the user doesn't want the CV saved.",
          "",
          "Data marked 'simulated' is sample data for the demo. Never present a candidate as lying: say what the records show and suggest asking the person or a referee.",
        ].join("\n"),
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
      description:
        "The company's open positions with their requirements and how many candidates each has. Call it before add_candidate to propose which job a CV fits.",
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
        "Check a CV without saving it: reads the jobs from the text and compares each one with the network's records. Returns the verdict, each line's status, what was flagged and who could confirm. To evaluate a CV for a job and keep it, use add_candidate instead.",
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
          "To keep it, add it to a job with add_candidate (call list_jobs to pick one).",
        ].join("\n"),
      );
    },
  );

  server.registerTool(
    "add_candidate",
    {
      title: "Add a candidate to a job",
      description:
        "Adds a CV to one of the company's jobs as a new candidate and checks it right away, exactly as uploading it in the app: reads the jobs from the CV, compares each one with the network's records and scores it against the job's requirements. Returns the check and the candidate_id. Call list_jobs first and confirm the job with the user. Give the CV as cv_text (preferred) or as cv_pdf_base64.",
      inputSchema: {
        job_id: z.string().describe("The job to add the candidate to (job_id from list_jobs), confirmed with the user."),
        cv_text: z.string().min(80).optional().describe("The CV as plain text, with each job's company, title and dates."),
        cv_pdf_base64: z.string().optional().describe("The CV PDF, base64-encoded. Only when you can't pass the text."),
        file_name: z.string().optional().describe("The CV's file name, shown in the app (e.g. 'Ana Ruiz CV.pdf')."),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    },
    async ({ job_id, cv_text, cv_pdf_base64, file_name }) => {
      if (!cv_text && !cv_pdf_base64) return error("Give the CV as cv_text or cv_pdf_base64.");
      const posiciones = await listar();
      const p = posiciones.find((x) => x.id === job_id);
      if (!p) return error("No job with that job_id. Call list_jobs to get them.");

      const form = new FormData();
      if (cv_pdf_base64) {
        const bytes = Buffer.from(cv_pdf_base64.replace(/^data:[^,]*,/, ""), "base64");
        if (bytes.subarray(0, 4).toString() !== "%PDF") return error("cv_pdf_base64 isn't a PDF. Pass the CV as cv_text instead.");
        form.set("fichero", new File([bytes], file_name?.trim() || "CV.pdf", { type: "application/pdf" }));
      } else {
        form.set("texto", cv_text!);
        if (file_name?.trim()) form.set("nombre", file_name.trim());
      }
      // The same handler as the app's upload, so the candidate is stored, checked and followed up identically.
      const res = await subirCandidato(new Request(enlace(`/api/positions/${job_id}/candidates`), { method: "POST", body: form }), {
        params: Promise.resolve({ id: job_id }),
      });
      const d = (await res.json()) as { candidato?: CandidatoPos; error?: string };
      const c = d.candidato;
      if (!c) return error(d.error ?? `Couldn't add the CV (${res.status}).`);
      const ficha = enlace(`/positions/${job_id}/candidates/${c.id}`);
      if (c.estado === "error") return error(`Added ${c.nombre} to ${p.titulo}, but the check failed: ${c.error}. Open it to retry: ${ficha}`);

      const { filas } = await filasOrdenadas();
      const f = filas.find((x) => x.p.id === job_id && x.c.id === c.id);
      const r = c.resultado;
      const exp = c.claims?.experiencias ?? [];
      const partes = [
        `Added ${c.nombre}${c.titular ? `, ${c.titular}` : ""} to ${p.titulo} (job_id ${job_id}, candidate_id ${c.id}).`,
        r ? `Verdict: ${VEREDICTO[r.veredicto]} · consistency score ${r.puntuacion}/100` : "Saved; the check against the records is off on this server.",
        ...(f ? [`Priority: ${PRIORIDAD[f.prioridad.nivel]} — ${f.prioridad.titular}. Next step: ${f.prioridad.siguiente}.`] : []),
        "",
        "CV lines:",
        ...(exp.length ? lineasTexto(exp, r) : ["- No jobs read from the CV."]),
      ];
      if (r) partes.push("", "What the check flagged:", ...hallazgosTexto(r.hallazgos, exp));
      if (f?.prioridad.coberturas.length)
        partes.push(
          "",
          "Job requirements:",
          ...f.prioridad.coberturas.map((x) => `- ${x.requisito.critico ? "[must] " : ""}${x.requisito.texto}: ${COBERTURA[x.estado]} — ${frase(x.motivo)}`),
        );
      if (r) partes.push("", "Who could confirm:", ...referentesTexto(r.referentes, 3));
      partes.push("", `Open in Fast check: ${ficha}`);
      return texto(partes.join("\n"));
    },
  );

  return server;
}

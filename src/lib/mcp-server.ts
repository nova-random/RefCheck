// The RefCheck MCP server: what a recruiter can ask any AI assistant that speaks MCP about their own jobs and
// candidates. It reads the company's data, checks a CV without saving it (check_cv), adds a CV to a job
// (add_candidate), and creates or imports jobs (create_job, import_jobs). Each write goes through the same
// route handler as the app, so nothing behaves differently. Nothing can be deleted or sent from here.
// Every tool reads through the same store as the web app, with the session of the key's owner (see
// app/api/mcp/route.ts), so RLS keeps each company's data apart. Replies are short plain text with links
// back to the app; identifiers in them (job_id, candidate_id) feed the next call.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { POST as leerImportacion } from "@/app/api/import/route";
import { POST as leerOfertaApi } from "@/app/api/posting/route";
import { POST as subirCandidato } from "@/app/api/positions/[id]/candidates/route";
import { POST as leerRequisitosApi } from "@/app/api/positions/[id]/requirements/route";
import { POST as crearPosiciones } from "@/app/api/positions/route";
import { MCP } from "./agentes";
import { PLATAFORMAS } from "./job-boards";
import { verificar } from "./checks";
import { extraerClaims, hayClave } from "./claude";
import { alertas, cifras, filasCandidatos, type FilaCandidato } from "./dashboard";
import {
  COBERTURA,
  frase,
  hallazgosTexto,
  informeCandidato,
  informeTexto,
  lineasTexto,
  PRIORIDAD,
  referentesTexto,
  rutaPdf,
  VEREDICTO,
} from "./informe-texto";
import { estadoCandidato, estadoPuesto } from "./estado-mcp";
import { MIME_VISTA, URI_VISTA, URI_VISTA_ANTERIOR, VISTA_HTML } from "./mcp-vista";
import { pdfCandidato } from "./informe-candidato";
import { posicionSimulada } from "./positions";
import { listar } from "./store";
import type { CandidatoPos, FuentePosicion, OfertaAgrupada, OfertaLeida, Posicion } from "./positions";

const ORDEN_NIVEL = { alta: 0, media: 1, sin_comprobar: 2, baja: 3 } as const;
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
const normal = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

async function filasOrdenadas() {
  const posiciones = await listar();
  const filas = filasCandidatos(posiciones).sort(
    (a, b) => ORDEN_NIVEL[a.prioridad.nivel] - ORDEN_NIVEL[b.prioridad.nivel] || b.prioridad.puntos - a.prioridad.puntos,
  );
  return { posiciones, filas };
}

export function crearServidor({ origen }: { origen: string }) {
  const server = new McpServer(
    { name: MCP.nombre, title: MCP.titulo, version: MCP.version },
    {
      instructions:
        [
          "RefCheck verifies candidates' CVs line by line against a professional network: which jobs the records confirm, which they contradict, and who could confirm the rest.",
          "",
          "Questions about hiring: start with get_overview or list_candidates; use get_candidate for one person's detail.",
          "How validation is going for every candidate of a job: get_job_status (in chats that support it, it also draws the status as a view).",
          "How a candidate's validation is going (what the records say, what the verification agent found, which referees were emailed, whether the email went out, and what each one answered): get_candidate.",
          "When the user wants the report as a document or a PDF to share: get_report_pdf.",
          "",
          "When the user gives you CVs to evaluate (files or pasted text), add them to a job so they stay in RefCheck:",
          "1. Call list_jobs and, for each CV, propose the job that fits it best (title and requirements), with a one-line reason. If none fits, say so.",
          "2. Wait for the user to confirm the job (or pick another) before adding anything. One confirmation can cover several CVs.",
          "3. Call add_candidate once per CV with that job_id. Pass the CV as text when you can read it; pass the PDF as base64 only if you have the file but can't read it.",
          "4. Report each result: verdict, what the records confirm or contradict, which must-have requirements are in doubt, and who could confirm. Close with the candidate's link.",
          "Use check_cv instead only if the user doesn't want the CV saved.",
          "",
          "When no job fits, or the user wants to add jobs:",
          "- From a posting (its text, or a link to it): create_job with posting. RefCheck reads the title, place and the requirements to validate.",
          "- From just a role (\"a senior Java developer in Madrid\"): create_job with title and, if given, notes on what they look for.",
          "- From the company's ATS (Greenhouse, Lever, Ashby, Personio, Workable, SmartRecruiters, Recruitee) or InfoJobs: import_jobs with the platform and account, first without posting_ids to list what's published; show the list, ask which ones to bring in, then call it again with those posting_ids.",
          "Confirm with the user before creating or importing. Then carry on: propose the new job for the CVs and add them.",
          "",
          "Data marked 'simulated' is sample data for the demo. Never present a candidate as lying: say what the records show and suggest asking the person or a referee.",
        ].join("\n"),
    },
  );
  const enlace = (ruta: string) => `${origen}${ruta}`;
  const leer = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } as const;
  // Chats that support MCP Apps draw the tool's result with this view; ChatGPT reads the same template key.
  const conVista = { ui: { resourceUri: URI_VISTA }, "openai/outputTemplate": URI_VISTA } as const;

  for (const [nombre, uriVista] of [["status-view", URI_VISTA], ["status-view-fast-check", URI_VISTA_ANTERIOR]] as const)
    server.registerResource(
      nombre,
      uriVista,
      { title: "Validation status", description: "Draws a job's or a candidate's validation status in the chat.", mimeType: MIME_VISTA },
      async (uri) => ({ contents: [{ uri: uri.href, mimeType: MIME_VISTA, text: VISTA_HTML, _meta: { ui: { prefersBorder: true } } }] }),
    );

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
        "How one candidate's validation is going: each CV line and what the records say, what the check flagged, each requirement of the job and how well it is backed, who in the network could confirm it, what the verification agent found on the open claims, and the reference check (who was asked, whether their email went out and to which address, and how each answer was read: confirms, qualifies, contradicts).",
      inputSchema: {
        job_id: z.string().describe("job_id from list_candidates or list_jobs."),
        candidate_id: z.string().describe("candidate_id from list_candidates."),
      },
      annotations: leer,
      _meta: conVista,
    },
    async ({ job_id, candidate_id }) => {
      const { filas } = await filasOrdenadas();
      const f = filas.find((x) => x.p.id === job_id && x.c.id === candidate_id);
      if (!f) return error("No candidate with those ids. Call list_candidates to get them.");
      return {
        ...texto(
          [
            informeTexto(informeCandidato(f)),
            "",
            `Open in RefCheck: ${enlace(`/positions/${f.p.id}/candidates/${f.c.id}`)}`,
            `Report as PDF: ${enlace(rutaPdf(f))}`,
          ].join("\n"),
        ),
        structuredContent: { ...estadoCandidato(f, enlace, rutaPdf(f)) },
      };
    },
  );

  server.registerTool(
    "get_job_status",
    {
      title: "Job validation status",
      description:
        "How validation is going for every candidate of one job: priority, verdict, CV lines confirmed / to confirm / contradicted, requirements backed, the verification agent's progress, referees asked and answered, and each one's next step. Chats that support it draw this as a view.",
      inputSchema: { job_id: z.string().describe("job_id from list_jobs.") },
      annotations: leer,
      _meta: conVista,
    },
    async ({ job_id }) => {
      const { posiciones, filas } = await filasOrdenadas();
      const p = posiciones.find((x) => x.id === job_id);
      if (!p) return error("No job with that id. Call list_jobs to get it.");
      const fs = filas.filter((f) => f.p.id === p.id);
      if (!fs.length) return texto(`${p.titulo} has no candidates yet. Add them in RefCheck: ${enlace(`/positions/${p.id}`)}`);
      const e = estadoPuesto(fs, enlace);
      const n = e.cifras.porNivel;
      return {
        ...texto(
          [
            `${p.titulo} (job_id ${p.id}): ${fs.length} candidates, ${e.cifras.comprobados} checked · ${n.alta} to validate first, ${n.media} to validate, ${n.baja} ready, ${n.sin_comprobar} not checked.`,
            "",
            ...e.candidatos.map((x) => {
              const r = x.referencias;
              return [
                `- ${x.nombre} (candidate_id ${x.candidate_id}) · ${x.prioridad.texto}${x.simulado ? " · simulated" : ""}`,
                `  ${x.veredicto ? `Verdict: ${x.veredicto.texto} (${x.veredicto.puntuacion}/100) · CV lines: ${x.lineas.confirmadas} confirmed, ${x.lineas.porConfirmar} to confirm, ${x.lineas.contradichas} contradicted` : x.comprobacion}${x.requisitos.total ? ` · requirements confirmed: ${x.requisitos.confirmados}/${x.requisitos.total}` : ""}`,
                `  ${x.agente ? `${x.agente.texto} · ` : ""}Referees: ${r.pedidas ? `${r.respondidas} of ${r.pedidas} answered${r.contradicen ? `, ${r.contradicen} answers contradict the CV` : ""}` : "none asked"}`,
                `  Next: ${x.siguiente}`,
              ].join("\n");
            }),
            "",
            `Open the job: ${e.puesto.enlace}`,
          ].join("\n"),
        ),
        structuredContent: { ...e },
      };
    },
  );

  server.registerTool(
    "get_report_pdf",
    {
      title: "Verification report (PDF)",
      description:
        "One candidate's verification report as a PDF file, to save or share: the same document the candidate page exports (summary of verified, doubtful, unverified and false claims, the embellishment risk, each claim with what the CV says, what was found and the evidence, and the interview guide). Also returns a link that downloads it from RefCheck when signed in.",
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
      const informe = await pdfCandidato(f.c, f.p);
      if (!informe) return error(f.c.error ?? "This CV hasn't been checked yet, so there is no report.");
      const { pdf, nombre } = informe;
      return {
        content: [
          { type: "text" as const, text: `${nombre} (${Math.ceil(pdf.length / 1024)} KB).\nDownload it from RefCheck: ${enlace(rutaPdf(f))}` },
          {
            type: "resource" as const,
            resource: { uri: enlace(rutaPdf(f)), mimeType: "application/pdf", blob: Buffer.from(pdf).toString("base64") },
          },
        ],
      };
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
      const res = await subirCandidato(new Request(enlace(`/api/positions/${job_id}/candidates?esperar=1`), { method: "POST", body: form }), {
        params: Promise.resolve({ id: job_id }),
      });
      const d = (await res.json()) as { candidato?: CandidatoPos; duplicado?: boolean; error?: string };
      const c = d.candidato;
      if (!c) return error(d.error ?? `Couldn't add the CV (${res.status}).`);
      const ficha = enlace(`/positions/${job_id}/candidates/${c.id}`);
      if (d.duplicado)
        return texto(
          `${c.nombre} is already in ${p.titulo} (candidate_id ${c.id}), so this CV wasn't added again. Use get_candidate for their check. Open in RefCheck: ${ficha}`,
        );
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
      partes.push("", `Open in RefCheck: ${ficha}`);
      return texto(partes.join("\n"));
    },
  );

  // Calls an app route handler with this request's session (same code path as the web app).
  async function ruta<T>(
    handler: (req: Request, ctx: { params: Promise<{ id: string }> }) => Promise<Response>,
    path: string,
    init: RequestInit,
    id = "",
  ): Promise<{ ok: boolean; d: T & { error?: string } }> {
    const res = await handler(new Request(enlace(path), init), { params: Promise.resolve({ id }) });
    return { ok: res.ok, d: (await res.json()) as T & { error?: string } };
  }
  const leerRequisitos = (p: Posicion) =>
    ruta<{ posicion?: Posicion }>(leerRequisitosApi, `/api/positions/${p.id}/requirements`, { method: "POST", body: new FormData() }, p.id);
  const crear = (posiciones: unknown[], fuente: FuentePosicion) =>
    ruta<{ posiciones?: Posicion[] }>(crearPosiciones as never, "/api/positions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ posiciones, fuente }),
    });
  const resumenPuesto = (p: Posicion) =>
    [
      `${p.titulo} (job_id ${p.id})${[p.departamento, p.ubicacion].filter(Boolean).length ? ` — ${[p.departamento, p.ubicacion].filter(Boolean).join(" · ")}` : ""}`,
      p.requisitos.length ? `  Requirements: ${p.requisitos.map((r) => `${r.critico ? "must" : "nice"}: ${r.texto}`).join("; ")}` : "  Requirements: not read yet.",
      `  ${enlace(`/positions/${p.id}`)}`,
    ].join("\n");

  server.registerTool(
    "create_job",
    {
      title: "Create a job",
      description:
        "Creates a job in RefCheck, as in the app's Import page. Give posting (the posting's text, or a link to it) and RefCheck reads the title, place and the requirements CVs are scored against. Or give just title (plus notes on what they look for) and the requirements are worked out from that. Confirm with the user first. Returns the job_id for add_candidate.",
      inputSchema: {
        posting: z.string().optional().describe("The job posting: its full text, or a link to it."),
        title: z.string().optional().describe("The role, when there is no posting (e.g. 'Senior Java developer'). Overrides the title read from a posting."),
        notes: z.string().optional().describe("Without a posting: what they look for, in the user's words (years, stack, sector…)."),
        location: z.string().optional().describe("Where the job is, if known."),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    },
    async ({ posting, title, notes, location }) => {
      if (!posting?.trim() && !title?.trim()) return error("Give the posting (text or link) or at least the job title.");
      let creada: Posicion | undefined;
      if (posting?.trim()) {
        const form = new FormData();
        form.set("texto", posting.trim());
        const leida = await ruta<{ oferta?: OfertaLeida; documento?: string; url?: string | null; descripcion?: string }>(leerOfertaApi as never, "/api/posting", {
          method: "POST",
          body: form,
        });
        if (!leida.ok || !leida.d.oferta) return error(leida.d.error ?? "Couldn't read that posting. Paste its text instead.");
        const o = leida.d.oferta;
        const r = await crear(
          [
            {
              ...o,
              titulo: title?.trim() || o.titulo,
              ubicacion: location?.trim() || o.ubicacion,
              descripcion: leida.d.descripcion,
              url: leida.d.url ?? null,
              documento: null,
            },
          ],
          leida.d.url ? "enlace" : "documento",
        );
        if (!r.ok || !r.d.posiciones?.[0]) return error(r.d.error ?? "Couldn't create the job.");
        creada = r.d.posiciones[0];
      } else {
        // Without notes the title alone is the description, so the requirements can still be worked out.
        const r = await crear([{ titulo: title!.trim(), ubicacion: location?.trim() || null, descripcion: notes?.trim() || title!.trim() }], "manual");
        if (!r.ok || !r.d.posiciones?.[0]) return error(r.d.error ?? "Couldn't create the job.");
        creada = r.d.posiciones[0];
        const l = await leerRequisitos(creada).catch(() => null);
        if (l?.d.posicion) creada = l.d.posicion;
      }
      return texto([`Created the job:`, resumenPuesto(creada), "", "Next: add CVs to it with add_candidate (job_id above)."].join("\n"));
    },
  );

  server.registerTool(
    "import_jobs",
    {
      title: "Import jobs from the company's ATS or InfoJobs",
      description:
        "Brings the company's published postings into RefCheck. First call without posting_ids: lists what's published (nothing is saved). Show it to the user, ask which ones to import, then call again with those posting_ids: each becomes a job and its requirements are read (up to 10 per call).",
      inputSchema: {
        platform: z.enum([...PLATAFORMAS, "infojobs"]).describe("Where the postings are published."),
        account: z.string().min(2).describe("The company's account on it: the slug or the careers page link (e.g. 'derporis' or 'derporis.jobs.personio.de')."),
        posting_ids: z.array(z.string()).max(10).optional().describe("posting_id values from the list to import. Omit to only list."),
        query: z.string().optional().describe("When listing: only postings whose title or place contains this (e.g. 'backend', 'Madrid')."),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    },
    async ({ platform, account, posting_ids, query }) => {
      const imp = await ruta<{ ofertas?: OfertaAgrupada[]; total?: number; resultados?: { error: string | null }[] }>(leerImportacion as never, "/api/import", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ plataformas: [{ plataforma: platform, cuenta: account }] }),
      });
      const fallo = imp.d.resultados?.find((x) => x.error)?.error;
      if (!imp.ok || fallo) return error(imp.d.error ?? fallo ?? "Couldn't read that account.");
      const ofertas = imp.d.ofertas ?? [];
      if (!ofertas.length) return texto(`No open postings on ${platform} for "${account}".`);

      if (!posting_ids?.length) {
        const ya = new Set((await listar()).map((p) => normal(p.titulo)));
        const q = query?.trim() ? normal(query.trim()) : null;
        const vistas = q ? ofertas.filter((o) => normal(`${o.titulo} ${o.ubicacion ?? ""} ${o.departamento ?? ""}`).includes(q)) : ofertas;
        if (!vistas.length) return texto(`${ofertas.length} open postings on ${platform} for "${account}", none matching "${query}".`);
        return texto(
          [
            `${q ? `${vistas.length} of ${ofertas.length}` : (imp.d.total ?? ofertas.length)} open postings on ${platform} for "${account}"${q ? ` matching "${query}"` : ""}${ofertas.some((o) => o.publicadaEn.some((x) => x.simulado)) ? " (simulated for the demo)" : ""}:`,
            ...vistas.slice(0, 40).map(
              (o) => `- ${o.titulo}${o.ubicacion ? ` · ${o.ubicacion}` : ""} (posting_id ${o.externalId})${ya.has(normal(o.titulo)) ? " · already a job in RefCheck" : ""}`,
            ),
            ...(vistas.length > 40 ? [`…and ${vistas.length - 40} more. Narrow it with query.`] : []),
            "",
            "Nothing saved yet. Ask the user which ones to import, then call import_jobs again with their posting_ids.",
          ].join("\n"),
        );
      }

      const elegidas = ofertas.filter((o) => posting_ids.includes(o.externalId));
      if (!elegidas.length) return error("None of those posting_ids are on that account now. Call import_jobs without posting_ids to list them.");
      const r = await crear(elegidas, platform as FuentePosicion);
      if (!r.ok || !r.d.posiciones) return error(r.d.error ?? "Couldn't import those postings.");
      // Read the requirements now, four at a time, so the reply can show them.
      const cola = [...r.d.posiciones];
      const hechas = new Map<string, Posicion>();
      await Promise.all(
        Array.from({ length: 4 }, async () => {
          for (let p = cola.shift(); p; p = cola.shift()) {
            const l = p.requisitosEstado === "leyendo" ? await leerRequisitos(p).catch(() => null) : null;
            hechas.set(p.id, l?.d.posicion ?? p);
          }
        }),
      );
      const faltan = posting_ids.length - elegidas.length;
      return texto(
        [
          `Imported ${elegidas.length} ${elegidas.length === 1 ? "job" : "jobs"}${faltan ? ` (${faltan} posting_id${faltan === 1 ? "" : "s"} not found)` : ""}:`,
          ...r.d.posiciones.map((p) => resumenPuesto(hechas.get(p.id) ?? p)),
          "",
          "Next: add CVs to them with add_candidate.",
        ].join("\n"),
      );
    },
  );

  return server;
}

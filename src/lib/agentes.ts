// What RefCheck tells agents about itself: the one-line description and the MCP server's tools, shared by
// llms.txt, /docs, the MCP server card, openapi.json and the landing's JSON-LD so they say the same thing.
// The tool names are checked against the MCP server in agentes.test.ts.

export const DESCRIPCION =
  "RefCheck verifies candidates' CVs line by line against a professional network: which jobs the records confirm, which they contradict, and who could confirm the rest.";

export const MCP = { nombre: "fast-check", titulo: "RefCheck", version: "1.0.0", ruta: "/api/mcp" } as const;

/** The site's public address: the production domain on Vercel, else the local dev server. */
export const SITIO = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : `http://localhost:${process.env.PORT ?? 3000}`;

/** The MCP server's tools, grouped by what they are for. */
export const HERRAMIENTAS: { grupo: string; tools: { nombre: string; que: string }[] }[] = [
  {
    grupo: "See where hiring stands",
    tools: [
      { nombre: "get_overview", que: "What is validated across the company's candidates and what needs someone now." },
      { nombre: "list_candidates", que: "Candidates across jobs, filtered by status or a search." },
      { nombre: "get_candidate", que: "One candidate in detail: what the records say, what the agent found, which referees answered." },
      { nombre: "get_job_status", que: "Validation status of every candidate in a job." },
      { nombre: "get_report_pdf", que: "A candidate's full report as a PDF to share." },
    ],
  },
  {
    grupo: "Add jobs",
    tools: [
      { nombre: "list_jobs", que: "The company's jobs and the requirements each one validates." },
      { nombre: "create_job", que: "A job from a posting's text or link, or from a title and notes." },
      { nombre: "import_jobs", que: "Jobs published on Greenhouse, Lever, Ashby, Personio, Workable, SmartRecruiters, Recruitee or InfoJobs." },
    ],
  },
  {
    grupo: "Check CVs",
    tools: [
      { nombre: "add_candidate", que: "Add a CV (text or PDF) to a job and verify it." },
      { nombre: "check_cv", que: "Verify a CV once, without saving it." },
    ],
  },
];

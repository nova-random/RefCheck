// /llms.txt — a short map of RefCheck for agents: what it does and how to connect to its MCP server.
export function GET(request: Request) {
  const o = new URL(request.url).origin;
  const texto = `# RefCheck

> RefCheck verifies candidates' CVs line by line against a professional network: which jobs the records confirm, which they contradict, and who could confirm the rest.

## Use RefCheck from an AI assistant

- [MCP server](${o}/api/mcp): Streamable HTTP. Sign in with OAuth, or send a personal key from Connect AI as \`Authorization: Bearer fc_…\`
- [MCP server card](${o}/.well-known/mcp/server-card.json): name, transport and endpoint of the MCP server
- [OAuth protected resource metadata](${o}/.well-known/oauth-protected-resource): how an MCP client signs the recruiter in
- [Connect AI](${o}/connect): create and revoke personal keys (requires an account)

## MCP tools

- get_overview, list_candidates, get_candidate: what is validated across the company's candidates, and one person's detail
- list_jobs, create_job, import_jobs: the jobs candidates are validated against
- add_candidate, check_cv: verify a CV (saved to a job, or one-off)
- get_job_status: validation status of every candidate in a job
- get_report_pdf: a candidate's report as a PDF

## App

- [Sign in](${o}/login): the recruiter app
`;
  return new Response(texto, { headers: { "Content-Type": "text/markdown; charset=utf-8" } });
}

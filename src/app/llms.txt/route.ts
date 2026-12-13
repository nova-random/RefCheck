// /llms.txt — a short map of RefCheck for agents: what it does, how to connect to its MCP server, and its pages.
import { DESCRIPCION, HERRAMIENTAS, MCP } from "@/lib/agentes";

export function GET(request: Request) {
  const o = new URL(request.url).origin;
  const tools = HERRAMIENTAS.flatMap((g) => g.tools.map((t) => `- ${t.nombre}: ${t.que}`)).join("\n");
  const texto = `# RefCheck

> ${DESCRIPCION}

## Use RefCheck from an AI assistant

- [Docs](${o}/docs): endpoint, authentication, tools and example requests
- [MCP server](${o}${MCP.ruta}): Streamable HTTP. Sign in with OAuth, or send a personal key from Connect AI as \`Authorization: Bearer fc_…\`
- [MCP server card](${o}/.well-known/mcp/server-card.json): name, transport and endpoint of the MCP server
- [OpenAPI](${o}/openapi.json): the MCP endpoint described as an HTTP API
- [OAuth protected resource metadata](${o}/.well-known/oauth-protected-resource): how an MCP client signs the recruiter in

## MCP tools

${tools}

## About

- [Home](${o}/): what RefCheck does and how
- [About](${o}/about): what it checks and how it decides
- [Privacy](${o}/privacy): what data it handles and who processes it
- [Terms](${o}/terms)
- [Contact](${o}/contact)
`;
  return new Response(texto, { headers: { "Content-Type": "text/markdown; charset=utf-8" } });
}

// /openapi.json — the public API: the MCP endpoint, as JSON-RPC over HTTP with a bearer token.
// The app's own REST routes (/api/positions…) are internal to the web app and are not described here.
import { DESCRIPCION, HERRAMIENTAS, MCP } from "@/lib/agentes";
import { CORS } from "@/lib/oauth";

export function GET(request: Request) {
  const o = new URL(request.url).origin;
  const tools = HERRAMIENTAS.flatMap((g) => g.tools.map((t) => t.nombre));
  const error = { $ref: "#/components/schemas/JsonRpcError" };
  const spec = {
    openapi: "3.1.0",
    info: {
      title: "RefCheck MCP API",
      version: MCP.version,
      description: `${DESCRIPCION} The API is an MCP server (Model Context Protocol, Streamable HTTP): every call is a JSON-RPC 2.0 message posted to ${MCP.ruta}. Tools: ${tools.join(", ")}.`,
    },
    externalDocs: { description: "How to connect, with examples", url: `${o}/docs` },
    servers: [{ url: o }],
    security: [{ oauth: ["fastcheck"] }, { key: [] }],
    paths: {
      [MCP.ruta]: {
        post: {
          operationId: "mcp",
          summary: "Send an MCP JSON-RPC message (initialize, tools/list, tools/call…)",
          requestBody: {
            required: true,
            content: { "application/json": { schema: { $ref: "#/components/schemas/JsonRpcRequest" }, example: { jsonrpc: "2.0", id: 1, method: "tools/list" } } },
          },
          responses: {
            "200": { description: "JSON-RPC result", content: { "application/json": { schema: { type: "object" } } } },
            "401": {
              description: "No token, or the key was revoked. WWW-Authenticate points to the OAuth protected resource metadata.",
              headers: { "WWW-Authenticate": { schema: { type: "string" } } },
              content: { "application/json": { schema: error } },
            },
            "502": { description: "The session for the key couldn't be opened.", content: { "application/json": { schema: error } } },
            "503": { description: "No accounts configured on this deployment.", content: { "application/json": { schema: error } } },
          },
        },
      },
    },
    components: {
      securitySchemes: {
        oauth: {
          type: "oauth2",
          description: "OAuth 2.1 with PKCE and dynamic client registration.",
          flows: { authorizationCode: { authorizationUrl: `${o}/oauth/authorize`, tokenUrl: `${o}/api/oauth/token`, scopes: { fastcheck: "Read and add the company's jobs and candidates" } } },
        },
        key: { type: "http", scheme: "bearer", description: "A personal key (fc_…) created in Connect AI." },
      },
      schemas: {
        JsonRpcRequest: {
          type: "object",
          required: ["jsonrpc", "method"],
          properties: { jsonrpc: { const: "2.0" }, id: { type: ["string", "integer"] }, method: { type: "string" }, params: { type: "object" } },
        },
        JsonRpcError: {
          type: "object",
          properties: { jsonrpc: { const: "2.0" }, id: { type: "null" }, error: { type: "object", properties: { code: { type: "integer" }, message: { type: "string" } } } },
        },
      },
    },
  };
  return Response.json(spec, { headers: CORS });
}

export const OPTIONS = () => new Response(null, { status: 204, headers: CORS });

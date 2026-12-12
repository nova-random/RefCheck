// One-off: creates the verification agent, the contacts agent and their environment in Managed Agents (lib/agente.ts).
// Run it with the same Anthropic key as Vercel (the vault with Nova's token lives in that organization):
//
//   npm run agente-setup
//
// Reuses AGENTE_ID / AGENTE_CONTACTOS_ID / AGENTE_ENV_ID if set: then it updates the agents to the current
// prompt and tools (a new version) instead of creating others. Prints the ids to put in Vercel.
import Anthropic from "@anthropic-ai/sdk";
import { existsSync, readFileSync } from "node:fs";
import { NOVA_CONTACTOS, NOVA_LECTURA, NOVA_MCP_URL, SYSTEM_AGENTE, SYSTEM_CONTACTOS } from "../src/lib/agente";

function cargarEnvLocal() {
  if (!existsSync(".env.local")) return;
  for (const linea of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(linea);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

async function main() {
  cargarEnvLocal();
  if (!process.env.ANTHROPIC_API_KEY) throw new Error("Falta ANTHROPIC_API_KEY");
  const client = new Anthropic();

  let envId = process.env.AGENTE_ENV_ID;
  if (!envId) {
    // Unrestricted: the web tools reach any site. The sandbox's own tools are off (see below).
    const env = await client.beta.environments.create({ name: "verificador-cv", config: { type: "cloud", networking: { type: "unrestricted" } } });
    envId = env.id;
    console.log("Entorno creado.");
  }

  const definicion = (name: string, system: string, nova: string[]) => ({
    name,
    model: "claude-opus-5-5",
    system,
    mcp_servers: [{ type: "url" as const, name: "nova", url: NOVA_MCP_URL }],
    tools: [
      {
        // Only the web tools: no bash or files, the agent has nothing to run.
        type: "agent_toolset_20260401" as const,
        default_config: { enabled: false },
        configs: [
          { name: "web_search" as const, enabled: true, permission_policy: { type: "always_allow" as const } },
          { name: "web_fetch" as const, enabled: true, permission_policy: { type: "always_allow" as const } },
        ],
      },
      {
        // Nova: only the tools listed. Nothing that sends messages or starts campaigns.
        type: "mcp_toolset" as const,
        mcp_server_name: "nova",
        default_config: { enabled: false },
        configs: nova.map((n) => ({ name: n, enabled: true, permission_policy: { type: "always_allow" as const } })),
      },
    ],
  });

  async function crearOActualizar(id: string | undefined, def: ReturnType<typeof definicion>): Promise<string> {
    if (id) {
      const actual = await client.beta.agents.retrieve(id);
      await client.beta.agents.update(id, { ...def, version: actual.version });
      console.log(`${def.name}: actualizado.`);
      return id;
    }
    const nuevo = await client.beta.agents.create(def);
    console.log(`${def.name}: creado.`);
    return nuevo.id;
  }

  // The verifier only reads Nova; the contacts agent may also reveal emails (only after the recruiter approves).
  const agenteId = await crearOActualizar(process.env.AGENTE_ID, definicion("Verificador de CV", SYSTEM_AGENTE, NOVA_LECTURA));
  const contactosId = await crearOActualizar(process.env.AGENTE_CONTACTOS_ID, definicion("Contactos de referentes", SYSTEM_CONTACTOS, NOVA_CONTACTOS));

  console.log(`\nAGENTE_ID=${agenteId}\nAGENTE_CONTACTOS_ID=${contactosId}\nAGENTE_ENV_ID=${envId}`);
  console.log("Ponlos en .env.local y en las variables de Vercel (junto con NOVA_VAULT_ID).");
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { HERRAMIENTAS } from "./agentes";

test("the tools listed for agents are exactly the ones the MCP server registers", () => {
  const fuente = readFileSync(new URL("./mcp-server.ts", import.meta.url), "utf8");
  const registradas = [...fuente.matchAll(/registerTool\(\s*"([a-z_]+)"/g)].map((m) => m[1]).sort();
  const listadas = HERRAMIENTAS.flatMap((g) => g.tools.map((t) => t.nombre)).sort();
  assert.deepEqual(listadas, registradas);
});

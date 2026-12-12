// Runs the CV fact-checker on the 3 demo CVs and shows, per distortion, whether its stage was flagged.
// Run: npm run perfil-demo (with ANTHROPIC_API_KEY set, Claude judges the achievements too)
import { readFileSync } from "node:fs";
import path from "node:path";
import { hayClave, juzgarLogros } from "../src/lib/claude";
import { evaluarCv } from "../src/lib/evaluar";
import type { CvClaims } from "../src/lib/types";

interface Entrada {
  id: string;
  persona_id: string;
  clase: string;
  claims: CvClaims;
  distorsiones: { tipo: string; etapa: number | null; afirmado: string; verdad: string }[];
}

const verdad = JSON.parse(readFileSync(path.join(process.cwd(), "data", "cvs", "verdad.json"), "utf8")) as Entrada[];

async function main() {
  for (const id of ["demo-veraz", "demo-adornado", "demo-falso"]) {
    const e = verdad.find((x) => x.id === id);
    if (!e) throw new Error(`Falta ${id} en verdad.json`);
    const perfil = await evaluarCv(e.claims, { personaId: e.persona_id, juez: hayClave() ? juzgarLogros : undefined });
    const conteo: Record<string, number> = { verified: 0, partial: 0, unverified: 0, false: 0 };
    for (const c of perfil.checks) conteo[c.status]++;
    console.log(`\n${id} (${e.clase}, ${e.persona_id}): ${perfil.checks.length} checks`, conteo);
    for (const d of e.distorsiones) {
      if (d.etapa === null) {
        console.log(`  [sin etapa] ${d.tipo}: ${d.afirmado} (verdad: ${d.verdad})`);
        continue;
      }
      // Achievement checks have no stage: a logro_* distortion is caught by any flagged achievement check.
      const deLaDistorsion = (c: (typeof perfil.checks)[number]) =>
        d.tipo.startsWith("logro") ? c.tipo === "logro" : c.etapa === d.etapa;
      const marcados = perfil.checks.filter((c) => deLaDistorsion(c) && (c.status === "partial" || c.status === "false"));
      const estado = marcados.length ? `DETECTADA (${marcados.map((c) => `${c.id}:${c.status}`).join(", ")})` : "NO DETECTADA";
      console.log(`  etapa ${d.etapa} ${d.tipo}: ${estado}`);
    }
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

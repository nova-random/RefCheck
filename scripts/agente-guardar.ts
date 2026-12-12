// Runs the real verification agent (lib/agente.ts) on the example CVs and saves each finished run in
// data/agente-guardado.json, so the demo opens with the agent already done and has a Plan B if Nova fails.
//   npm run agente-guardar                 → the example positions' candidates (seed) and the 3 demo CVs
//   npm run agente-guardar -- demo-falso   → only these (verdad.json ids or seed candidate ids)
//   add --rehacer to run again CVs that already have a saved run
// Spends Claude and Nova credits: one agent session per CV with something left to check.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

for (const linea of existsSync(".env.local") ? readFileSync(".env.local", "utf8").split(/\r?\n/) : []) {
  const m = /^([A-Z0-9_]+)=(.*)$/.exec(linea.trim());
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
}
delete process.env.AGENTE_SOLO_GUARDADO;

const FICHERO = path.join(process.cwd(), "data", "agente-guardado.json");
const ESPERA_MS = 15_000;
const MAX_MS = 20 * 60_000;

async function main() {
  // After the env: agente.ts reads its ids when it loads.
  const { consultarAgente, hayAgente, huellaCv, iniciarAgente } = await import("../src/lib/agente");
  const { verificar } = await import("../src/lib/checks");
  const { perfilCompleto } = await import("../src/lib/perfil-verificado");
  const { posicionesEjemplo } = await import("../src/lib/seed");
  type CandidatoPos = import("../src/lib/positions").CandidatoPos;
  type Posicion = import("../src/lib/positions").Posicion;
  if (!hayAgente()) throw new Error("Faltan ANTHROPIC_API_KEY, AGENTE_ID o AGENTE_ENV_ID en .env.local");

  const args = process.argv.slice(2);
  const rehacer = args.includes("--rehacer");
  const ids = args.filter((a) => !a.startsWith("--"));

  // What to run: the seed's checked candidates, each with its position, and the demo CVs on the first position.
  const posiciones = posicionesEjemplo();
  const trabajos: { c: CandidatoPos; pos: Posicion }[] = posiciones.flatMap((pos) =>
    pos.candidatos.filter((c) => c.estado === "listo" && c.claims).map((c) => ({ c, pos })),
  );
  const verdad = JSON.parse(readFileSync(path.join(process.cwd(), "data", "cvs", "verdad.json"), "utf8")) as {
    id: string;
    persona_id: string;
    claims: NonNullable<CandidatoPos["claims"]>;
  }[];
  for (const id of ["demo-veraz", "demo-adornado", "demo-falso"]) {
    const e = verdad.find((x) => x.id === id)!;
    const c = {
      id, nombre: e.claims.nombre, titular: e.claims.titular, ciudad: e.claims.ciudad, personaId: e.persona_id,
      fuente: "ejemplo", fichero: null, estado: "listo", error: null, claims: e.claims,
      resultado: verificar(e.claims, e.persona_id), texto: null, mentiras: null, autorizacion: "si", creado: new Date().toISOString(),
    } as CandidatoPos;
    trabajos.push({ c, pos: posiciones[0] });
  }

  const guardados = JSON.parse(readFileSync(FICHERO, "utf8")) as Record<string, unknown>;
  const elegidos = trabajos.filter(({ c }) => (!ids.length || ids.includes(c.id)) && (rehacer || !guardados[huellaCv(c)]));
  console.log(`${elegidos.length} CV para el agente${ids.length ? "" : " (seed + demo)"}.`);

  const resultados = await Promise.all(
    elegidos.map(async ({ c, pos }) => {
      const nombre = c.claims!.nombre || c.nombre;
      try {
        const perfil = await perfilCompleto({ ...c, agente: null }, pos, "Derporis");
        if (!perfil) throw new Error("sin perfil");
        let e = await iniciarAgente({ ...c, agente: null }, pos, perfil);
        const inicio = Date.now();
        while (e.estado === "corriendo" && Date.now() - inicio < MAX_MS) {
          await new Promise((r) => setTimeout(r, ESPERA_MS));
          e = await consultarAgente(e);
        }
        console.log(`  ${c.id} ${nombre}: ${e.estado}${e.error ? ` (${e.error})` : ""}, ${e.resultados?.length ?? 0} líneas, ${e.colegas?.length ?? 0} colegas`);
        // A run with nothing to check adds nothing: it would only block a real session later.
        const util = e.estado === "listo" && ((e.resultados?.length ?? 0) > 0 || (e.colegas?.length ?? 0) > 0);
        return util ? { huella: huellaCv(c), nombre, agente: { ...e, guardado: undefined } } : null;
      } catch (error) {
        console.log(`  ${c.id} ${nombre}: error (${(error as Error).message})`);
        return null;
      }
    }),
  );

  // Re-read before writing, in case another run saved meanwhile.
  const actual = JSON.parse(readFileSync(FICHERO, "utf8")) as Record<string, unknown>;
  for (const r of resultados) if (r) actual[r.huella] = { nombre: r.nombre, guardado: new Date().toISOString(), agente: r.agente };
  writeFileSync(FICHERO, JSON.stringify(actual, null, 2) + "\n");
  console.log(`Guardados: ${resultados.filter(Boolean).length}. Total en el fichero: ${Object.keys(actual).length}.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

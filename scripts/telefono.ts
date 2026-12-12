// Sets the phone number the voice agent calls for one referee (src/lib/telefonos.ts). With SUPABASE_URL and
// SUPABASE_SERVICE_ROLE_KEY (.env.local) it goes to the database that production reads; otherwise to
// store/telefonos.json for local runs.
//   npm run telefono -- R201 "+34 600 111 222"     (R201: Cristian, CPO at Nova Talent)
//   npm run telefono -- R201                         shows the number stored now
import { existsSync, readFileSync } from "node:fs";

for (const linea of existsSync(".env.local") ? readFileSync(".env.local", "utf8").split(/\r?\n/) : []) {
  const m = /^([A-Z0-9_]+)=(.*)$/.exec(linea.trim());
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
}

async function main() {
  const { personaPorId } = await import("../src/lib/data");
  const { normalizarTelefono } = await import("../src/lib/llamada");
  const { guardarTelefono, telefonosDe } = await import("../src/lib/telefonos");
  const [persona, ...resto] = process.argv.slice(2);
  if (!persona) throw new Error('Usage: npm run telefono -- R201 "+34 600 111 222"');
  const nombre = personaPorId.get(persona)?.nombre_ficticio;
  if (!nombre) throw new Error(`${persona} isn't anyone in data/respuestas.json.`);
  if (!resto.length) {
    const t = (await telefonosDe([persona])).get(persona);
    console.log(t ? `${nombre} (${persona}): ${t.slice(0, 4)}…${t.slice(-3)}` : `${nombre} (${persona}) has no number.`);
    return;
  }
  const telefono = normalizarTelefono(resto.join(" "));
  if (!telefono) throw new Error("That number doesn't look right: write it with the country code, like +34 600 111 222.");
  const donde = await guardarTelefono({ persona_id: persona, nombre, telefono });
  console.log(`${nombre} (${persona}) will be called at ${telefono.slice(0, 4)}…${telefono.slice(-3)} (${donde === "supabase" ? "database" : "store/telefonos.json"}).`);
}
main().catch((e) => {
  console.error((e as Error).message);
  process.exit(1);
});

// Offline eval of the deterministic checks, no API calls.
// For every dataset person with 2+ stages: build the honest CV and a CV with 4 injected lies,
// run the checks on the structured claims, and count false alarms and caught lies.
// Run: npm run eval
import { construirCv, personasDemo } from "../src/lib/demo";
import { verificar } from "../src/lib/checks";
import type { Codigo } from "../src/lib/types";

const ids = personasDemo().map((p) => p.id);
// "red": the candidate is a Nova member, so their own history is on file.
// "fuera": same CVs, but treated as someone outside the network (only registry, timeline and peers).
const modo = process.argv[2] === "fuera" ? "fuera" : "red";
const sinIdentificar = modo === "fuera";
let honestosLimpios = 0;
const falsasAlarmas = new Map<Codigo, number>();
const veredictosHonestos = { Consistente: 0, Revisar: 0, "Alto riesgo": 0 };
const veredictosFalsos = { Consistente: 0, Revisar: 0, "Alto riesgo": 0 };
const cazadas = new Map<string, [number, number]>();

for (const id of ids) {
  const honesto = construirCv(id, false)!;
  const r = verificar(honesto.claims, null, sinIdentificar);
  veredictosHonestos[r.veredicto]++;
  const alertas = r.hallazgos.filter((h) => h.nivel === "alerta");
  if (alertas.length === 0) honestosLimpios++;
  for (const h of r.hallazgos.filter((h) => h.nivel === "alerta" || h.nivel === "aviso"))
    falsasAlarmas.set(h.codigo, (falsasAlarmas.get(h.codigo) ?? 0) + 1);

  const falso = construirCv(id, true)!;
  const rf = verificar(falso.claims, null, sinIdentificar);
  veredictosFalsos[rf.veredicto]++;
  for (const m of falso.mentiras) {
    const pillada = rf.hallazgos.some(
      (h) => (h.nivel === "alerta" || h.nivel === "aviso") && m.detectadaPor.includes(h.codigo) && (m.etapa === null || h.etapa === m.etapa),
    );
    const [c, t] = cazadas.get(m.tipo) ?? [0, 0];
    cazadas.set(m.tipo, [c + (pillada ? 1 : 0), t + 1]);
  }
}

const n = ids.length;
console.log(
  modo === "red"
    ? `Modo red: candidato miembro de Nova, identificado por nombre (+ empresa), sin dar el id. ${n} de 200 personas con 2+ etapas.\n`
    : `Modo fuera: candidato externo, sin historial propio. ${n} de 200 personas con 2+ etapas.\n`,
);
console.log(`CV honestos sin ninguna alerta: ${honestosLimpios} de ${n}`);
console.log(`Veredicto en CV honestos:`, veredictosHonestos);
console.log(`Avisos o alertas en CV honestos, por tipo:`, Object.fromEntries(falsasAlarmas));
console.log(`\nVeredicto en CV con 4 mentiras:`, veredictosFalsos);
console.log(`Mentiras detectadas, por tipo:`);
for (const [tipo, [c, t]] of cazadas) console.log(`  ${tipo}: ${c} de ${t}`);

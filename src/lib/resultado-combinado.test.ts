import assert from "node:assert/strict";
import { test } from "node:test";
import type { Check, Perfil } from "../app/candidate-profile/data";
import { lineasParaAgente, leerRespuesta } from "./agente";
import { combinarResultado, resolverDerivadas } from "./resultado-combinado";
import type { CvClaims, ResultadoCheck } from "./types";

const fuente = { kind: "Employment record", name: "Acme — HR record", detail: "2019-01 – 2021-06" };
const check = (o: Partial<Check> = {}): Check => ({
  id: "x",
  label: "Worked at Acme",
  status: "verified",
  claimed: "Acme",
  found: null,
  confidence: 90,
  method: [],
  sources: [fuente],
  ...o,
});
const perfilDe = (checks: Record<string, Check>) => ({ checks, checkOrder: Object.keys(checks) }) as unknown as Perfil;

const motor: ResultadoCheck = { candidato: null, puntuacion: 93, veredicto: "Consistente", hallazgos: [], etapas: [], referentes: [] };

test("the overall score counts every false and doubtful claim of the profile, a stage at most once", () => {
  const p = perfilDe({
    "e0-co": check(),
    "e0-role": check({ status: "partial" }),
    "e0-dates": check({ status: "false" }), // stage 0 costs 20, not 27
    "e1-co": check({ status: "false" }),
    "e1-dates": check({ status: "false" }), // stage 1 costs 20
    years: check({ status: "partial" }), // 7
    "logro-0": check({ status: "false" }), // 20
    "pub-0": check({ status: "false" }), // simulated public footprint: doesn't count
  });
  const r = combinarResultado(motor, p);
  assert.equal(r.puntuacion, 100 - 20 - 20 - 7 - 20);
  assert.equal(r.veredicto, "Alto riesgo");
  assert.deepEqual(r.motor, { puntuacion: 93, veredicto: "Consistente" });
  assert.equal(r.combinado?.falsas, 4);
  assert.equal(r.combinado?.contradichas, 2);
});

test("recomputing is idempotent and an agent verdict can raise the score again", () => {
  const dudosa = combinarResultado(motor, perfilDe({ "e0-co": check({ status: "partial" }), "e0-dates": check() }));
  assert.equal(dudosa.puntuacion, 93);
  const otraVez = combinarResultado(dudosa, perfilDe({ "e0-co": check(), "e0-dates": check() }));
  assert.equal(otraVez.puntuacion, 100);
  assert.equal(otraVez.combinado?.pendientes, 0);
  assert.deepEqual(otraVez.motor, { puntuacion: 93, veredicto: "Consistente" });
});

test("a job left out of the CV still counts, since the profile has no claim for it", () => {
  const r = combinarResultado(
    { ...motor, hallazgos: [{ codigo: "ETAPA_OMITIDA", nivel: "alerta", titulo: "Job left out", detalle: "", etapa: null, evidencia: [] }] },
    perfilDe({ "e0-co": check() }),
  );
  assert.equal(r.puntuacion, 80);
});

const claims = {
  experiencias: [
    { empresa: "Now Corp", puesto: "Lead", inicio: "2021-01", fin: null },
    { empresa: "Old Co", puesto: "Engineer", inicio: "2018-01", fin: "2021-06" },
  ],
} as unknown as CvClaims;
const solape = (o: Partial<Check> = {}) =>
  check({ label: "Two jobs at once", status: "unverified", sources: [], found: "Old Co and Now Corp overlap by 5 months.", ...o });

test("a derived concern is a confirmed fact once the dates behind it are verified, and still worth asking", () => {
  const p = resolverDerivadas(perfilDe({ "e0-dates": check(), "e1-dates": check(), "e0-t0": solape({ question: "Both at once?" }) }), claims, []);
  assert.equal(p.checks["e0-t0"].status, "verified");
  assert.equal(p.checks["e0-t0"].sources.length, 1);
  assert.equal(p.checks["e0-t0"].question, "Both at once?");
});

test("a derived concern stays open while one stage's dates aren't settled, and points at a false one", () => {
  const abierta = resolverDerivadas(perfilDe({ "e0-dates": check(), "e1-dates": check({ status: "unverified", sources: [] }), "e0-t0": solape() }), claims, []);
  assert.equal(abierta.checks["e0-t0"].status, "unverified");
  const falsa = resolverDerivadas(perfilDe({ "e0-dates": check(), "e1-dates": check({ status: "false", label: "Old Co dates" }), "e0-t0": solape() }), claims, []);
  assert.equal(falsa.checks["e0-t0"].status, "unverified");
  assert.match(falsa.checks["e0-t0"].method.at(-1)!, /Old Co dates/);
});

test("an informative concern (a gap) is simply verified once its dates are", () => {
  const hueco = solape({ label: "Gap in the career", found: "8 months between Old Co and Now Corp." });
  const p = resolverDerivadas(perfilDe({ "e0-dates": check(), "e1-dates": check(), "e0-t1": hueco }), claims, [
    { codigo: "HUECO", nivel: "info", titulo: "Gap in the career", detalle: "", etapa: 0, evidencia: [] },
  ]);
  assert.equal(p.checks["e0-t1"].status, "verified");
});

test("every stage fact goes to the agent, even past 20 claims, and doubtful employers too", () => {
  const checks: Record<string, Check> = {};
  for (let i = 0; i < 9; i++) for (const x of ["co", "role", "dates"]) checks[`e${i}-${x}`] = check({ status: "unverified", sources: [] });
  checks["e3-co"] = check({ status: "partial" }); // not in our records: may be invented
  for (let k = 0; k < 6; k++) checks[`logro-${k}`] = check({ status: "unverified", sources: [] });
  const ids = lineasParaAgente(perfilDe(checks));
  assert.equal(ids.filter((id) => /^e\d+-/.test(id)).length, 27);
  assert.ok(ids.includes("e3-co"));
  assert.equal(ids.filter((id) => id.startsWith("logro-")).length, 0);
});

test("the agent's JSON is read from the last fenced block", () => {
  const texto = 'Draft:\n```json\n{"lineas":[]}\n```\nFinal:\n```json\n{"lineas":[{"id":"a","status":"false","sources":[{"kind":"k","name":"n","detail":"d"}]}]}\n```';
  assert.equal(leerRespuesta(texto, ["a"])?.[0]?.status, "false");
});

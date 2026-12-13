import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { verificar } from "./checks";
import { historialPorPersona, normalizar } from "./data";
import type { CandidatoPos, Posicion } from "./positions";
import { perfilCompleto } from "./perfil-verificado";
import type { Check } from "@/app/candidate-profile/data";
import { aplicarReferentes, clasificarDeterminista, type Clasificacion, type ContactoRef } from "./referentes";
import { aprobarReferentes, preguntarReferentes, responderReferente } from "./referentes-servidor";

const verdad = JSON.parse(readFileSync(path.join(process.cwd(), "data", "cvs", "verdad.json"), "utf8")) as {
  id: string;
  persona_id: string;
  claims: CandidatoPos["claims"];
}[];

function candidato(id: string): { c: CandidatoPos; pos: Posicion } {
  const e = verdad.find((x) => x.id === id)!;
  const c = {
    id, nombre: e.claims!.nombre, titular: null, ciudad: null, personaId: e.persona_id, fuente: "ejemplo", fichero: null,
    estado: "listo", error: null, claims: e.claims, resultado: verificar(e.claims!, e.persona_id), texto: null,
    mentiras: null, autorizacion: "no", creado: "2026-12-12",
  } as CandidatoPos;
  return { c, pos: { id: "p", titulo: "Test", requisitos: [], candidatos: [c] } as unknown as Posicion };
}

async function todoRespondido(id: string) {
  const { c: c0, pos } = candidato(id);
  let c = aprobarReferentes(await preguntarReferentes(c0, pos, "Acme"));
  for (const ct of c.referentes!) c = await responderReferente(c, ct.id);
  return c;
}

test("a truthful CV: whatever is asked, the simulated referees confirm it", async () => {
  const c = await todoRespondido("demo-veraz");
  const ps = c.referentes!.flatMap((ct) => ct.preguntas);
  assert.ok(ps.length > 0);
  for (const p of ps) assert.equal(p.respuesta?.clasificacion, "confirma", p.checkId);
});

test("caps, past stages only, and nobody at the current company", async () => {
  for (const id of ["demo-veraz", "demo-adornado", "demo-falso"]) {
    const { c, pos } = candidato(id);
    const cts = (await preguntarReferentes(c, pos, "Acme")).referentes!;
    const claims = new Map<string, number>();
    for (const ct of cts) {
      assert.ok(ct.preguntas.length <= 2);
      for (const p of ct.preguntas) claims.set(p.checkId, (claims.get(p.checkId) ?? 0) + 1);
      for (const p of ct.preguntas) assert.ok(c.claims!.experiencias[p.etapa].fin, `${id} asks about the current stage`);
      const actuales = c.claims!.experiencias.filter((x) => !x.fin).map((x) => normalizar(x.empresa));
      const hoy = (historialPorPersona.get(ct.referente.persona_id) ?? []).filter((e) => !e.fin).map((e) => normalizar(e.empresa));
      assert.ok(!hoy.some((e) => actuales.includes(e)), `${id} writes to someone at the current company`);
      assert.ok(!/position|role at Acme|CV/i.test(ct.cuerpo), "the message must not say it checks a CV");
    }
    assert.ok(claims.size <= 3);
    for (const n of claims.values()) assert.ok(n <= 2);
  }
});

test("referees are only asked about claims the records left open, never one already verified", async () => {
  for (const id of ["demo-veraz", "demo-adornado", "demo-falso"]) {
    const { c, pos } = candidato(id);
    const perfil = (await perfilCompleto(c, pos, "Acme"))!;
    const cts = (await preguntarReferentes(c, pos, "Acme")).referentes!;
    for (const p of cts.flatMap((ct) => ct.preguntas)) assert.notEqual(perfil.checks[p.checkId].status, "verified", `${id} asks about ${p.checkId}`);
  }
});

test("simulated replies (no key) catch the inflated achievement and the false title", async () => {
  const ador = await todoRespondido("demo-adornado");
  const logro = ador.referentes!.flatMap((ct) => ct.preguntas).find((p) => p.checkId === "logro-0");
  assert.equal(logro?.respuesta?.clasificacion, "matiza");
  const falso = await todoRespondido("demo-falso");
  const puesto = falso.referentes!.flatMap((ct) => ct.preguntas).find((p) => p.checkId === "e6-role");
  assert.equal(puesto?.respuesta?.clasificacion, "contradice");
});

test("typed replies without a key: simple rules and the first sentence as quote", () => {
  assert.deepEqual(clasificarDeterminista("No, she was never a director. She was an analyst."), {
    clasificacion: "contradice",
    cita: "No, she was never a director.",
  });
  assert.equal(clasificarDeterminista("Yes, that's correct.").clasificacion, "confirma");
  assert.equal(clasificarDeterminista("I don't remember, sorry.").clasificacion, "no_sabe");
});

test("a referee who only qualifies a title doesn't soften what the records already contradict", () => {
  const base = { label: "Title", claimed: "Directora de hotel", found: "Official title: Subdirectora de hotel", confidence: 90, method: [], sources: [] };
  const con = (clasificacion: Clasificacion) =>
    [
      {
        id: "ref-R186", referente: { nombre: "Agustina S.", rol_actual: "Recruiter" }, empresa: "Marenta Hoteles", estado: "respondido",
        preguntas: [{ checkId: "e2-role", tipo: "role", etapa: 2, afirmacion: "Directora de hotel", texto: "", respuesta: { clasificacion, cita: "She was Subdirectora de hotel." } }],
      },
    ] as unknown as ContactoRef[];
  const tras = (status: Check["status"], clasificacion: Clasificacion) => {
    const checks = { "e2-role": { ...base, status } as unknown as Check };
    aplicarReferentes(checks, con(clasificacion));
    return checks["e2-role"];
  };

  const falsa = tras("false", "matiza");
  assert.equal(falsa.status, "false");
  assert.equal(falsa.found, base.found);
  assert.match(falsa.sources[0].detail, /Qualifies: “She was Subdirectora de hotel.”/);
  // Anything else still follows the referee: a doubtful claim they qualify, or a false one they confirm.
  assert.equal(tras("unverified", "matiza").status, "partial");
  assert.equal(tras("false", "confirma").status, "verified");
  assert.equal(tras("partial", "contradice").status, "false");
});

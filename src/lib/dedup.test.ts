import assert from "node:assert/strict";
import { test } from "node:test";
import { duplicadoDe, huellaDe } from "./dedup";
import type { CandidatoPos } from "./positions";

function cand(id: string, extra: Partial<CandidatoPos> = {}): CandidatoPos {
  return {
    id,
    nombre: "",
    titular: null,
    ciudad: null,
    personaId: null,
    fuente: "texto",
    fichero: null,
    estado: "listo",
    error: null,
    claims: null,
    resultado: null,
    texto: null,
    mentiras: null,
    autorizacion: "no",
    creado: "2026-12-12T00:00:00Z",
    ...extra,
  };
}

const claims = (nombre: string, ...empresas: string[]) =>
  ({
    nombre,
    titular: null,
    ciudad: null,
    anos_experiencia_declarados: null,
    experiencias: empresas.map((empresa) => ({ empresa })),
    formacion: [],
    logros: [],
  }) as unknown as CandidatoPos["claims"];

test("the same text is the same document, whatever its spacing or case", () => {
  assert.equal(huellaDe({ texto: "Ana Pérez\n\nBackend  at Kubbo" }), huellaDe({ texto: "ana pérez backend at KUBBO " }));
  assert.notEqual(huellaDe({ texto: "Ana Pérez" }), huellaDe({ texto: "Luis Gómez" }));
  assert.equal(huellaDe({}), null);
});

test("a CV already in the position is caught by document, network person or ATS applicant", () => {
  const h = huellaDe({ texto: "cv" });
  assert.equal(duplicadoDe([cand("a", { huella: h })], cand("b", { huella: h, estado: "comprobando" }))?.id, "a");
  assert.equal(duplicadoDe([cand("a", { personaId: "P1" })], cand("b", { personaId: "P1", estado: "comprobando" }))?.id, "a");
  const origen = { plataforma: "greenhouse", externalId: "42", simulado: true };
  assert.equal(duplicadoDe([cand("a", { origen })], cand("b", { origen: { ...origen } }))?.id, "a");
});

test("the same name only counts with a company in common: a name alone could be two people", () => {
  const ya = cand("a", { claims: claims("Ana Pérez", "Kubbo", "Indarta") });
  assert.equal(duplicadoDe([ya], cand("b", { claims: claims("ana perez", "Indarta") }))?.id, "a");
  assert.equal(duplicadoDe([ya], cand("b", { claims: claims("Ana Pérez", "Otra") })), null);
  assert.equal(duplicadoDe([ya], ya), null);
});

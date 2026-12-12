import assert from "node:assert/strict";
import { test } from "node:test";
import { trocear } from "./afirmaciones";
import type { CvClaims } from "./types";

const base: CvClaims = {
  nombre: "Prueba",
  titular: null,
  ciudad: null,
  anos_experiencia_declarados: 6,
  experiencias: [
    { empresa: "Nubeca", puesto: "Analista", ciudad: null, inicio: "2018-01", fin: "2020-12", descripcion: null },
    { empresa: "Otra", puesto: "Jefe", ciudad: null, inicio: "2021-01", fin: null, descripcion: null },
  ],
  formacion: ["Grado en Informática"],
  logros: ["Redujo costes un 30%"],
};

test("trocear produce las afirmaciones en orden", () => {
  const a = trocear(base);
  assert.deepEqual(
    a.map((x) => x.id),
    ["e0-empresa", "e0-puesto", "e0-fechas", "e1-empresa", "e1-puesto", "e1-fechas", "logro-0", "anos", "formacion-0"],
  );
  assert.equal(a.find((x) => x.id === "e0-puesto")?.label, "Analista en Nubeca");
  assert.equal(a.find((x) => x.id === "e1-fechas")?.claimed, "2021-01 – actualidad");
  assert.equal(a.find((x) => x.id === "anos")?.label, "6 años de experiencia");
  assert.equal(a.find((x) => x.id === "logro-0")?.etapa, null);
});

test("sin años declarados no hay afirmación anos", () => {
  const a = trocear({ ...base, anos_experiencia_declarados: null });
  assert.equal(a.some((x) => x.id === "anos"), false);
});

test("una etapa Autónomo/a produce sus tres afirmaciones", () => {
  const a = trocear({
    ...base,
    experiencias: [{ empresa: "Autónomo/a", puesto: "Consultor", ciudad: null, inicio: "2015-01", fin: "2017-12", descripcion: null }],
  });
  assert.equal(a.filter((x) => x.etapa === 0).length, 3);
});

test("el label del logro se recorta a 80 caracteres", () => {
  const largo = "x".repeat(100);
  const a = trocear({ ...base, logros: [largo] }).find((x) => x.id === "logro-0");
  assert.equal(a?.label, "x".repeat(80));
  assert.equal(a?.claimed, largo);
});

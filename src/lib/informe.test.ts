import assert from "node:assert/strict";
import { test } from "node:test";
import { demo } from "../app/candidate-profile/data";
import { agruparPorApartado, criticaSinFuentes, guiaInforme } from "./informe";

test("agrupa las líneas por apartado del CV, en el orden del CV", () => {
  const grupos = agruparPorApartado(demo);
  assert.deepEqual(
    grupos.map((g) => g.label),
    ["Summary", "Voltia Energy", "Tesla", "Ferrovial", "Education", "Certifications"],
  );
  assert.deepEqual(grupos.find((g) => g.item === "tesla")?.ids, ["t-co", "t-role", "t-dates", "t-proj", "t-team", "t-models"]);
  assert.equal(grupos.flatMap((g) => g.ids).length, demo.checkOrder.length);
});

test("una línea sin apartado conocido va a «Other»", () => {
  const grupos = agruparPorApartado({ checkOrder: ["a", "b"], checkItem: { a: "x" }, itemLabel: {} });
  assert.deepEqual(grupos, [
    { item: "x", label: "Other", ids: ["a"] },
    { item: "other", label: "Other", ids: ["b"] },
  ]);
});

test("la guía lleva primero las elegidas y después las demás no verificadas con pregunta, la peor primero", () => {
  const { enGuia, resto } = guiaInforme(demo, demo.guide);
  assert.deepEqual(enGuia, ["t-models", "t-proj", "t-team"]);
  assert.ok(!resto.some((id) => demo.guide.includes(id)));
  assert.ok(resto.every((id) => demo.checks[id].question && demo.checks[id].status !== "verified"));
  assert.equal(demo.checks[resto[0]].status, "partial");
  assert.equal(enGuia.length + resto.length, demo.checkOrder.filter((id) => demo.checks[id].question).length);
});

test("solo las críticas sin fuentes se marcan en rojo", () => {
  const base = demo.checks["f-30"];
  assert.equal(criticaSinFuentes(base), false);
  assert.equal(criticaSinFuentes({ ...base, critical: "Key for the role." }), true);
  assert.equal(criticaSinFuentes({ ...demo.checks["t-co"], critical: "Key for the role." }), false);
});

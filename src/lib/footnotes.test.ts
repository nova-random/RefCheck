import { test } from "node:test";
import assert from "node:assert/strict";
import { numerarFuentes } from "./footnotes";
import type { Hallazgo } from "./types";

const h = (evidencia: string[]) => ({ nivel: "alerta", titulo: "", detalle: "", etapa: 0, evidencia }) as unknown as Hallazgo;

test("numbers sources in order of appearance", () => {
  const b = h(["registro E031"]);
  const { fuentes, notas } = numerarFuentes([h(["historial R114#2"]), b]);
  assert.deepEqual(fuentes, ["historial R114#2", "registro E031"]);
  assert.deepEqual(notas(b), [2]);
});

test("reuses the number for a repeated row", () => {
  const b = h(["historial R114#2", "registro E031"]);
  const { fuentes, notas } = numerarFuentes([h(["historial R114#2"]), b]);
  assert.equal(fuentes.length, 2);
  assert.deepEqual(notas(b), [1, 2]);
});

test("finding without evidence has no notes", () => {
  const a = h([]);
  const { fuentes, notas } = numerarFuentes([a]);
  assert.deepEqual(fuentes, []);
  assert.deepEqual(notas(a), []);
});

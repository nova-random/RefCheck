import assert from "node:assert/strict";
import { test } from "node:test";
import type { Check, Perfil } from "../app/candidate-profile/data";
import { aplicarAgente, leerRespuesta, lineasParaAgente, type EstadoAgente } from "./agente";

const check = (o: Partial<Check> = {}): Check => ({
  id: "x",
  label: "Worked at Acme",
  status: "unverified",
  claimed: "Acme",
  found: null,
  confidence: 0,
  method: [],
  sources: [],
  ...o,
});

test("the agent gets unsettled claims, critical first, and critical doubtful ones", () => {
  const perfil = {
    checks: {
      a: check({ status: "verified", sources: [{ kind: "k", name: "n", detail: "d" }] }),
      b: check(),
      c: check({ critical: "must-have" }),
      d: check({ status: "partial", critical: "must-have" }),
      e: check({ status: "partial" }),
      "pub-0": check(),
    },
    checkOrder: ["a", "b", "c", "d", "e", "pub-0"],
  } as unknown as Perfil;
  assert.deepEqual(lineasParaAgente(perfil), ["c", "d", "b"]);
});

test("the agent's JSON is read from a fenced block or bare, keeping only the ids sent", () => {
  const json = `{"lineas":[{"id":"b","status":"verified","found":"On their profile","confidence":85,"method":["Searched Nova"],"sources":[{"kind":"Public profile","name":"Nova","detail":"https://x — Acme 2020"}]},{"id":"zz","status":"false"}]}`;
  const a = leerRespuesta("Done.\n```json\n" + json + "\n```", ["b"]);
  assert.equal(a?.length, 1);
  assert.equal(a?.[0].status, "verified");
  assert.equal(leerRespuesta(json, ["b"])?.[0].confidence, 85);
  assert.equal(leerRespuesta("I couldn't finish", ["b"]), null);
});

test("an agent verdict counts only with evidence", () => {
  const perfil = { checks: { b: check(), c: check() }, checkOrder: ["b", "c"] } as unknown as Perfil;
  const e: EstadoAgente = {
    sesion: "s",
    estado: "listo",
    lineas: ["b", "c"],
    creado: "",
    resultados: [
      { id: "b", status: "false", found: "Not on their profile", confidence: 80, method: [], sources: [{ kind: "Public profile", name: "Nova", detail: "url" }] },
      { id: "c", status: "verified", found: "Trust me", confidence: 90, method: [], sources: [] },
    ],
  };
  const out = aplicarAgente(perfil, e);
  assert.equal(out.checks.b.status, "false");
  assert.ok(out.checks.b.question);
  assert.equal(out.checks.c.status, "unverified");
});

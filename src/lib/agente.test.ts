import assert from "node:assert/strict";
import { test } from "node:test";
import type { Check, Perfil } from "../app/candidate-profile/data";
import { aplicarAgente, deducirEmail, etapasParaColegas, leerEmails, leerRespuesta, leerTodo, lineasParaAgente, type EstadoAgente } from "./agente";
import type { CandidatoPos } from "./positions";
import { colegasComoReferentes, type ContactoRef } from "./referentes";
import { buscarEmails } from "./referentes-servidor";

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

// —— colleagues found in Nova, and the referees' email addresses ——

const conClaims = (agente?: Partial<EstadoAgente>): CandidatoPos =>
  ({
    id: "c1",
    nombre: "Ana Pérez",
    claims: {
      nombre: "Ana Pérez",
      experiencias: [
        { empresa: "Now Corp", puesto: "Lead", inicio: "2023-01", fin: null },
        { empresa: "Old Co", puesto: "Engineer", inicio: "2019-01", fin: "2022-12" },
      ],
    },
    agente: agente ? { sesion: "s", estado: "listo", lineas: [], creado: "", ...agente } : null,
  }) as unknown as CandidatoPos;

test("colleagues go to the agent for past stages behind critical claims", () => {
  const perfil = {
    checks: { "e0-role": check({ critical: "x" }), "e1-role": check({ critical: "y" }), "e1-dates": check() },
    checkOrder: ["e0-role", "e1-role", "e1-dates"],
  } as unknown as Perfil;
  assert.deepEqual(etapasParaColegas(conClaims(), perfil, ["e1-dates"]), [1]);
});

test("the agent's colleagues are read, only for the stages it was asked about", () => {
  const json = `{"lineas":[],"colegas":[{"etapa":1,"nombre":"Luis Gil","nova_id":42,"desde":"2018-06","hasta":"2021-03","rol_actual":"CTO","empresa_actual":"Else"},{"etapa":0,"nombre":"Zoe"}]}`;
  const r = leerTodo(json, [], [1]);
  assert.equal(r?.colegas.length, 1);
  assert.equal(r?.colegas[0].nova_id, "42");
});

test("Nova colleagues become referees with the same rules: 6+ months overlap, not at the current company, 2 per stage", () => {
  const colega = (nombre: string, desde: string, hasta: string | null, empresa_actual = "Else") => ({
    etapa: 1, nombre, nova_id: nombre, rol_en_empresa: null, desde, hasta, rol_actual: "Engineer", empresa_actual,
  });
  const refs = colegasComoReferentes(
    conClaims({
      colegas: [
        colega("Corto", "2022-09", null), // 4 months
        colega("Mismo Sitio", "2018-01", "2022-12", "Now Corp"),
        colega("Ana Pérez", "2019-01", "2022-12"),
        colega("Largo", "2017-01", null), // 48 months
        colega("Medio", "2021-01", "2022-06"), // 18 months
        colega("Menos", "2021-06", "2022-06"), // 13 months
      ],
    }),
  );
  assert.deepEqual(refs.map((r) => r.nombre), ["Largo", "Medio"]);
  assert.equal(refs[0].persona_id, "nova:Largo");
  assert.equal(refs[0].coincidencia, "2019-01 – 2022-12");
});

test("email addresses: only well-formed ones for the ids sent; a guess says it is one", () => {
  const r = leerEmails(`{"emails":[{"id":"a","email":"Luis@Old.co","fuente":"nova"},{"id":"b","email":"nope"},{"id":"z","email":"x@y.com"}]}`, ["a", "b"]);
  assert.deepEqual(Object.keys(r ?? {}), ["a"]);
  assert.equal(r?.a.direccion, "luis@old.co");
  const g = deducirEmail("José Luis García", "Old Co S.L.");
  assert.equal(g.direccion, "jose.garcia@oldco.com");
  assert.equal(g.fuente, "deducido");
});

test("without the contacts agent, approved messages get a labelled guess and drafts get nothing", async () => {
  const ct = (id: string, estado: "borrador" | "enviado") =>
    ({ id, estado, empresa: "Old Co", referente: { persona_id: "nova:1", nombre: "Luis Gil" }, preguntas: [] }) as unknown as ContactoRef;
  const c = { ...conClaims(), referentes: [ct("a", "enviado"), ct("b", "borrador")] } as CandidatoPos;
  const out = await buscarEmails(c);
  assert.equal(out.referentes?.[0].email?.fuente, "deducido");
  assert.equal(out.referentes?.[1].email, undefined);
});

test("saved runs: the CV fingerprint ignores case and accents, and an unknown CV has none", async () => {
  const { agenteGuardado, huellaCv } = await import("./agente");
  const cv = (nombre: string, empresa: string) =>
    ({ nombre, claims: { nombre, experiencias: [{ empresa, inicio: "2020-01" }] } }) as unknown as CandidatoPos;
  assert.equal(huellaCv(cv("Íñigo S.", "Marenta Hoteles")), huellaCv(cv("inigo s.", "MARENTA HOTELES")));
  assert.equal(agenteGuardado(cv("Nadie Nunca", "Ninguna")), null);
});

test("Plan B: with AGENTE_SOLO_GUARDADO=1 and no saved run, no session starts and the profile keeps our data", async () => {
  const { iniciarAgente } = await import("./agente");
  process.env.AGENTE_SOLO_GUARDADO = "1";
  try {
    const c = { id: "x", nombre: "Nadie", claims: { nombre: "Nadie", experiencias: [] } } as unknown as CandidatoPos;
    const perfil = { checks: { x: check() }, checkOrder: ["x"] } as unknown as Perfil;
    const e = await iniciarAgente(c, { titulo: "T" } as never, perfil);
    assert.equal(e.sesion, null);
    assert.equal(e.estado, "listo");
    assert.deepEqual(e.resultados, []);
  } finally {
    delete process.env.AGENTE_SOLO_GUARDADO;
  }
});

test("after the critical claims, every stage's title and dates go before employers and achievements", () => {
  const ids = ["e0-co", "e0-role", "logro-0", "e1-co", "e1-dates", "e0-t0", "edu-0"];
  const perfil = { checks: Object.fromEntries(ids.map((id) => [id, check({ critical: id === "logro-0" ? "x" : undefined })])), checkOrder: ids } as unknown as Perfil;
  assert.deepEqual(lineasParaAgente(perfil), ["logro-0", "e0-role", "e1-dates", "e0-co", "e1-co", "edu-0"]);
});

test("the queue counts only live sessions of other candidates, and forgets stale ones", async () => {
  const { sesionesEnCurso } = await import("./agente");
  const ahora = new Date().toISOString();
  const viejo = new Date(Date.now() - 60 * 60_000).toISOString();
  const cand = (id: string, estado: EstadoAgente["estado"], creado = ahora, sesion: string | null = "s") =>
    ({ id, agente: { sesion, estado, lineas: [], creado } }) as unknown as CandidatoPos;
  const ps = [
    { candidatos: [cand("a", "corriendo"), cand("b", "corriendo", viejo), cand("c", "en_cola", ahora, null), cand("d", "listo")] },
    { candidatos: [cand("e", "corriendo")] },
  ] as unknown as Parameters<typeof sesionesEnCurso>[0];
  assert.equal(sesionesEnCurso(ps), 2);
  assert.equal(sesionesEnCurso(ps, "a"), 1);
});

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { evaluarCv, type JuezLogros } from "./evaluar";
import type { CvClaims } from "./types";

interface Entrada {
  id: string;
  persona_id: string;
  claims: CvClaims;
}
const verdad = JSON.parse(readFileSync(path.join(process.cwd(), "data", "cvs", "verdad.json"), "utf8")) as Entrada[];
const demo = (id: string) => verdad.find((e) => e.id === id)!;

const juezFalso = (llamadas: { n: number }): JuezLogros => async (logros) => {
  llamadas.n++;
  return Object.fromEntries(logros.map((l) => [l.id, { status: "false" as const, found: "x", confidence: 80 }]));
};

test("CV veraz de R132: ningún check falso", async () => {
  const e = demo("demo-veraz");
  const perfil = await evaluarCv(e.claims, { personaId: e.persona_id });
  assert.equal(perfil.candidato.persona_id, "R132");
  assert.deepEqual(perfil.checks.filter((c) => c.status === "false").map((c) => c.id), []);
});

test("CV adornado de R107: puesto de la etapa 3 y fechas de la etapa 0 no cuadran", async () => {
  const e = demo("demo-adornado");
  const perfil = await evaluarCv(e.claims, { personaId: e.persona_id });
  const por = (id: string) => perfil.checks.find((c) => c.id === id)!;
  assert.ok(["partial", "false"].includes(por("e3-puesto").status), por("e3-puesto").status);
  assert.ok(["partial", "false"].includes(por("e0-fechas").status), por("e0-fechas").status);
});

test("sin identificar al candidato, ninguna empresa sale falsa", async () => {
  const e = demo("demo-adornado");
  const perfil = await evaluarCv({ ...e.claims, nombre: "Persona Desconocida" });
  assert.equal(perfil.candidato.persona_id, null);
  const falsas = perfil.checks.filter((c) => c.tipo === "empresa" && c.status === "false");
  assert.deepEqual(falsas, []);
});

test("juez falso: los logros registrados salen falsos", async () => {
  const e = demo("demo-adornado");
  const llamadas = { n: 0 };
  const perfil = await evaluarCv(e.claims, { personaId: e.persona_id, juez: juezFalso(llamadas) });
  const logros = perfil.checks.filter((c) => c.tipo === "logro");
  assert.ok(logros.length > 0);
  assert.equal(llamadas.n, 1);
  assert.ok(logros.every((c) => c.status === "false"));
});

test("empresa solo_fechas_y_puesto: el juez no se llama", async () => {
  const claims: CvClaims = {
    nombre: "Begoña L.",
    titular: null,
    ciudad: null,
    anos_experiencia_declarados: null,
    experiencias: [
      { empresa: "Banco Meridia", puesto: "Desarrolladora front-end", ciudad: null, inicio: "2025-12", fin: null, descripcion: null },
    ],
    formacion: [],
    logros: ["Lideré la migración del portal web"],
  };
  const llamadas = { n: 0 };
  const perfil = await evaluarCv(claims, { personaId: "R019", juez: juezFalso(llamadas) });
  assert.equal(llamadas.n, 0);
  assert.equal(perfil.checks.find((c) => c.tipo === "logro")!.status, "unverified");
});

test("etapa Autónomo/a sin identificar: sus tres checks sin verificar", async () => {
  const claims: CvClaims = {
    nombre: "Persona Desconocida",
    titular: null,
    ciudad: null,
    anos_experiencia_declarados: null,
    experiencias: [{ empresa: "Autónomo/a", puesto: "Consultor", ciudad: null, inicio: "2020-01", fin: "2021-01", descripcion: null }],
    formacion: [],
    logros: [],
  };
  const perfil = await evaluarCv(claims);
  const etapa = perfil.checks.filter((c) => c.etapa === 0);
  assert.equal(etapa.length, 3);
  assert.ok(etapa.every((c) => c.status === "unverified"));
});

test("todo check que no es verified tiene question", async () => {
  for (const e of verdad) {
    const perfil = await evaluarCv(e.claims, { personaId: e.persona_id });
    for (const c of perfil.checks) {
      if (c.status !== "verified") assert.ok(c.question, `${e.id} ${c.id}`);
      else assert.equal(c.question, undefined);
    }
  }
});

test("demo-falso de R198: la etapa 1 en una empresa que no lo tuvo es falsa", async () => {
  const e = demo("demo-falso");
  const perfil = await evaluarCv(e.claims, { personaId: e.persona_id });
  const c = perfil.checks.find((x) => x.id === "e1-empresa")!;
  assert.equal(c.status, "false");
  assert.equal(c.confidence, 90);
});

test("cv-010: una empresa genérica ('Restaurante') no sale falsa", async () => {
  const e = demo("cv-010");
  const perfil = await evaluarCv(e.claims, { personaId: e.persona_id });
  assert.notEqual(perfil.checks.find((x) => x.id === "e0-empresa")!.status, "false");
});

test("demo-falso de R198: empresa inventada es falsa con confianza 85", async () => {
  const e = demo("demo-falso");
  const perfil = await evaluarCv(e.claims, { personaId: e.persona_id });
  const c = perfil.checks.find((x) => x.id === "e0-empresa")!;
  assert.equal(c.status, "false");
  assert.equal(c.confidence, 85);
});

test("varios puestos en la misma empresa en una sola entrada: las fechas cuadran", async () => {
  const e = demo("demo-veraz");
  const ultima = e.claims.experiencias[e.claims.experiencias.length - 1];
  const claims: CvClaims = {
    ...e.claims,
    experiencias: [{ ...ultima, inicio: "2020-09", fin: null }],
  };
  const perfil = await evaluarCv(claims, { personaId: "R132" });
  assert.equal(perfil.checks.find((x) => x.id === "e0-fechas")!.status, "verified");
});

test("fechas solo con año (enero a diciembre) se comparan por año", async () => {
  const claims: CvClaims = {
    nombre: "Persona R138",
    titular: null,
    ciudad: null,
    anos_experiencia_declarados: null,
    experiencias: [{ empresa: "Indarta", puesto: "Consultor de ingeniería aeronáutica", ciudad: null, inicio: "2016-01", fin: "2018-12", descripcion: null }],
    formacion: [],
    logros: [],
  };
  const perfil = await evaluarCv(claims, { personaId: "R138" });
  assert.equal(perfil.checks.find((x) => x.id === "e0-fechas")!.status, "verified");
});

test("pregunta: no se antepone 'El registro dice' si found ya empieza por 'El CV dice'", async () => {
  for (const e of verdad) {
    const perfil = await evaluarCv(e.claims, { personaId: e.persona_id });
    for (const c of perfil.checks) assert.ok(!c.question?.includes("The record says The CV says"), `${e.id} ${c.id}`);
  }
});

test("juez que falla: evaluarCv no se rompe y los logros quedan sin verificar", async () => {
  const e = demo("demo-adornado");
  const juezRoto: JuezLogros = async () => {
    throw new Error("API caída");
  };
  const original = console.error;
  console.error = () => {};
  let perfil;
  try {
    perfil = await evaluarCv(e.claims, { personaId: e.persona_id, juez: juezRoto });
  } finally {
    console.error = original;
  }
  const logros = perfil.checks.filter((c) => c.tipo === "logro");
  assert.ok(logros.length > 0);
  assert.ok(logros.every((c) => c.status === "unverified"));
  const e3 = perfil.checks.find((c) => c.id === "e3-puesto")!;
  assert.ok(["partial", "false"].includes(e3.status), e3.status);
});

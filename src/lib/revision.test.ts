import assert from "node:assert/strict";
import { test } from "node:test";
import type { Check, Perfil } from "../app/candidate-profile/data";
import { claveLinea, usarCache, type EntradaCache } from "./cache-verificaciones";
import { aplicarRevision, criticasDeterministas, exigirEvidencia, riesgoDeterminista, senalesAdorno, topeCriticas } from "./revision";
import type { CvClaims } from "./types";

const check = (o: Partial<Check> = {}): Check => ({
  id: "x",
  label: "Backend developer at Acme",
  status: "verified",
  claimed: "Backend developer",
  found: null,
  confidence: 90,
  method: [],
  sources: [{ kind: "Employment record", name: "Acme — HR record", detail: "Backend developer" }],
  ...o,
});

const claims: CvClaims = {
  nombre: "Ana P.",
  titular: "Senior backend engineer",
  ciudad: "Madrid",
  anos_experiencia_declarados: 6,
  experiencias: [
    { empresa: "Acme", puesto: "Senior backend engineer", ciudad: "Madrid", inicio: "2020-01", fin: null, descripcion: "Design scalable microservices in Java and Spring for high traffic platforms" },
    { empresa: "Beta", puesto: "Developer", ciudad: "Madrid", inicio: "2017-01", fin: "2019-12", descripcion: null },
  ],
  formacion: [],
  logros: ["Improved performance by 40%", "Reduced costs by 30%"],
  idiomas: [],
  certificaciones: [],
};

const pos = {
  descripcion: "You will design scalable microservices in Java and Spring for high traffic platforms.",
  requisitos: [
    { id: "r1", texto: "3+ years of Java backend", palabras: ["backend", "java"], anos_minimos: 3, critico: true },
    { id: "r2", texto: "Kubernetes", palabras: ["kubernetes"], anos_minimos: null, critico: false },
  ],
  enfoque: "Validate real years of Java backend first.",
};

test("a verdict without sources becomes not verified, with a question", () => {
  const checks = { a: check({ sources: [] }), b: check(), c: check({ status: "unverified", sources: [] }) };
  exigirEvidencia(checks);
  assert.equal(checks.a.status, "unverified");
  assert.ok(checks.a.question);
  assert.equal(checks.b.status, "verified");
  assert.equal(checks.c.status, "unverified");
});

test("copied phrases, round achievements and inconsistencies raise the risk", () => {
  const s = senalesAdorno(claims, pos, [
    { codigo: "TITULO_INFLADO", nivel: "alerta", titulo: "Title above the recorded one", detalle: "", etapa: 0, evidencia: [] },
  ]);
  assert.ok(s.frasesCalcadas.length >= 4, `copied: ${s.frasesCalcadas.length}`);
  assert.equal(s.logrosGenericos.length, 2);
  assert.equal(riesgoDeterminista(s).riesgo, "high");
  assert.equal(topeCriticas("high"), 8);
});

test("a plain CV is low risk", () => {
  const plano = { ...claims, logros: [], experiencias: claims.experiencias.map((e) => ({ ...e, descripcion: null })) };
  const r = riesgoDeterminista(senalesAdorno(plano, { descripcion: "We sell shoes.", requisitos: [] }));
  assert.equal(r.riesgo, "low");
});

test("critical claims are the ones backing a must-have, capped", () => {
  const lineas = [
    { id: "e0-role", label: "Senior backend engineer at Acme", claimed: "Senior backend engineer", item: "Experience · Acme" },
    { id: "e1-role", label: "Developer at Beta", claimed: "Developer", item: "Experience · Beta" },
    { id: "edu-0", label: "Degree in History", claimed: "Degree in History", item: "Education" },
  ];
  const c = criticasDeterministas(lineas, pos, 5);
  assert.deepEqual(c.map((x) => x.id), ["e0-role"]);
  assert.match(c[0].motivo, /must-have/);
  assert.equal(criticasDeterministas(lineas, pos, 0).length, 0);
});

test("critical claims without sources lead the guide; the cap depends on the risk", () => {
  const perfil = {
    checks: { a: check({ id: "a" }), b: check({ id: "b", status: "unverified", sources: [] }), c: check({ id: "c", status: "partial", question: "Why?" }) },
    checkOrder: ["a", "b", "c"],
    guide: ["c"],
  } as unknown as Perfil;
  const out = aplicarRevision(perfil, {
    riesgo: "low",
    motivos: ["x"],
    criticas: [1, 2, 3, 4, 5, 6].map((n) => ({ id: n === 1 ? "b" : n === 2 ? "a" : `zz${n}`, motivo: "m" })),
  });
  assert.equal(out.checks.b.critical, "m");
  assert.equal(out.checks.a.critical, "m");
  assert.equal(out.checks.c.critical, undefined);
  assert.ok(out.checks.b.question);
  assert.deepEqual(out.guide.slice(0, 2), ["b", "c"]);
  assert.equal(out.revision?.tope, 5);
});

test("the cache only fills claims this run couldn't settle", () => {
  const e = (estado: EntradaCache["estado"], dias: number): EntradaCache => ({
    estado,
    found: null,
    sources: [],
    confidence: 80,
    en: new Date(Date.now() - dias * 86_400_000).toISOString(),
  });
  assert.equal(usarCache({ status: "unverified" }, e("verified", 300)), true);
  assert.equal(usarCache({ status: "unverified" }, e("false", 300)), true);
  assert.equal(usarCache({ status: "unverified" }, e("partial", 2)), true);
  assert.equal(usarCache({ status: "unverified" }, e("partial", 8)), false);
  assert.equal(usarCache({ status: "partial" }, e("verified", 1)), false);
});

test("the cache key is the same claim of the same person, whatever the CV", () => {
  const c = { claims, personaId: "R001", resultado: null, nombre: "Ana P." };
  const otro = { ...c, claims: { ...claims, experiencias: [{ ...claims.experiencias[0], empresa: "ACME S.L." }] } };
  assert.equal(claveLinea(c, "e0-role", { claimed: "Senior backend engineer" }), claveLinea(otro, "e0-role", { claimed: "senior  backend engineer" }));
  assert.equal(claveLinea(c, "pub-0", { claimed: "x" }), null);
  assert.notEqual(claveLinea(c, "e0-role", { claimed: "Developer" }), claveLinea(c, "e0-role", { claimed: "Senior backend engineer" }));
});

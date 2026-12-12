import assert from "node:assert/strict";
import { test } from "node:test";
import { mismaEmpresa, revisarCvCandidato, tramosDe } from "./cv-review";
import type { VidaLaboral } from "./claude";
import type { CvClaims } from "./types";

// The sample of the upload screen (lib/cv-sample.ts), as Claude would read it.
const claims: CvClaims = {
  nombre: "Lucía Ferrer Molina",
  titular: "Analista de datos",
  ciudad: "Madrid",
  anos_experiencia_declarados: 10,
  experiencias: [
    { empresa: "Nubeca", puesto: "Analista de datos", ciudad: "Madrid", inicio: "2022-01", fin: null, descripcion: null },
    { empresa: "Marenta Hoteles", puesto: "Analista de revenue", ciudad: "Madrid", inicio: "2018-03", fin: "2021-12", descripcion: null },
    { empresa: "Indarta", puesto: "Analista de datos en prácticas", ciudad: "Madrid", inicio: "2017-06", fin: "2018-02", descripcion: null },
  ],
  formacion: ["Grado en Economía, Universidad Complutense de Madrid"],
  logros: [],
};
const vida: VidaLaboral = {
  es_vida_laboral: true,
  titular: "FERRER MOLINA, LUCIA",
  altas: [
    { empresa: "ALIMENTACION BRAVA S.L.", regimen: "general", alta: "2016-07-01", baja: "2016-08-31", parcial: 50, dias: 31 },
    { empresa: "MARENTA HOTELES S.A.", regimen: "general", alta: "2018-09-03", baja: "2021-12-31", parcial: 100, dias: 1216 },
    { empresa: "NUBECA CONSULTORIA S.L.", regimen: "general", alta: "2022-01-10", baja: null, parcial: 100, dias: 1796 },
  ],
};

test("employer names match across legal suffixes and extra words", () => {
  assert.ok(mismaEmpresa("Nubeca", "NUBECA CONSULTORIA S.L."));
  assert.ok(mismaEmpresa("Marenta Hoteles", "MARENTA HOTELES S.A."));
  assert.ok(!mismaEmpresa("Indarta", "NUBECA CONSULTORIA S.L."));
});

test("contract renewals with the same employer are one span", () => {
  const t = tramosDe({
    es_vida_laboral: true,
    titular: null,
    altas: [
      { empresa: "MOTORIA SA", regimen: "general", alta: "2020-01-01", baja: "2020-06-30", parcial: null, dias: null },
      { empresa: "MOTORIA SA", regimen: "general", alta: "2020-07-01", baja: "2021-03-31", parcial: null, dias: null },
    ],
  });
  assert.equal(t.length, 1);
});

test("with the report: a match, a gentle date note, and a line it doesn't cover", () => {
  const r = revisarCvCandidato(claims, vida);
  const [nubeca, marenta, indarta, grado] = r.lineas;
  assert.equal(r.vidaLaboral, "cruzada");
  assert.equal(nubeca.estado, "verificada");
  assert.match(nubeca.nota, /Matches your work-life report: Jan 2022 – today/);
  assert.equal(marenta.estado, "matizada");
  assert.match(marenta.nota, /Sep 2018 – Dec 2021, 6 months from the dates on your CV/);
  assert.equal(indarta.estado, "pendiente");
  assert.match(indarta.sugerencia!, /normal for work abroad, internships/);
  assert.equal(grado.tipo, "formacion");
  assert.deepEqual(r.noEnCv, [{ empresa: "ALIMENTACION BRAVA S.L.", fechas: "Jul 2016 – Aug 2016" }]);
  assert.equal(r.otroTitular, null);
  assert.ok(r.notas.some((n) => n.titulo === "Years of experience"));
});

test("the wording never accuses", () => {
  const r = revisarCvCandidato(claims, vida);
  const todo = JSON.stringify(r).toLowerCase();
  for (const palabra of ["false", "lie", "risk", "refuted", "inflated", "suspicious", "fake", "contradict"]) assert.ok(!todo.includes(palabra), palabra);
  assert.ok(r.lineas.every((l) => l.estado !== ("desmentida" as string)));
});

test("without the report every line waits, and says how to confirm it", () => {
  const r = revisarCvCandidato(claims, null);
  assert.equal(r.vidaLaboral, "no");
  assert.ok(r.lineas.every((l) => l.estado === "pendiente"));
  assert.match(r.lineas[0].sugerencia!, /Add your work-life report/);
});

test("a report in someone else's name is flagged", () => {
  const r = revisarCvCandidato(claims, { ...vida, titular: "GARCIA PEREZ, JUAN" });
  assert.equal(r.otroTitular, "GARCIA PEREZ, JUAN");
});

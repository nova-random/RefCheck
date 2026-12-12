import assert from "node:assert/strict";
import { test } from "node:test";
import { empleadoEn, periodoPara, registroDe, type EmpleadoRegistro } from "./registros";

const empleado: EmpleadoRegistro = {
  empleado_id: "T-1",
  persona_id: "RT",
  nombre: "Prueba",
  titulacion_acreditada: [],
  periodos: [
    { puesto_oficial: "Analista", departamento: "X", fecha_alta: "2018-01", fecha_baja: "2020-12", tipo_contrato: "Indefinido", evidencia: "a" },
    { puesto_oficial: "Jefe de equipo", departamento: "X", fecha_alta: "2021-01", fecha_baja: null, tipo_contrato: "Indefinido", evidencia: "b" },
  ],
  logros_registrados: [],
  feedback_de_companeros: [],
};

test("registroDe lee el registro de una empresa", () => {
  assert.equal(registroDe("E001")?.nombre, "Nubeca");
  assert.equal(registroDe("E999"), null);
});

test("empleadoEn busca por persona_id", () => {
  assert.equal(empleadoEn("E001", "R010")?.nombre, "Héctor V.");
  assert.equal(empleadoEn("E001", "R999"), null);
});

test("periodoPara elige el periodo con más solape", () => {
  assert.equal(periodoPara(empleado, "2021-03", null)?.puesto_oficial, "Jefe de equipo");
  assert.equal(periodoPara(empleado, "2019-01", "2019-06")?.puesto_oficial, "Analista");
  assert.equal(periodoPara(empleado, "2010-01", "2011-01"), null);
});

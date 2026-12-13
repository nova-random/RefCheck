import assert from "node:assert/strict";
import { test } from "node:test";
import { claveImportacion, vigente } from "./cache-importaciones";

test("the same account gives the same key however it was typed", () => {
  const clave = claveImportacion("linkedin", "linkedin.com/company/nova/jobs");
  assert.equal(claveImportacion("linkedin", " https://www.linkedin.com/company/Nova/jobs/ "), clave);
  assert.equal(claveImportacion("linkedin", "https://www.linkedin.com/company/nova/jobs/?viewAsMember=true"), clave);
  assert.notEqual(claveImportacion("infojobs", "linkedin.com/company/nova/jobs"), clave);
  assert.notEqual(claveImportacion("linkedin", "linkedin.com/company/otra/jobs"), clave);
});

test("a read is kept for seven days", () => {
  const ahora = new Date("2026-12-13T12:00:00Z");
  assert.equal(vigente("2026-12-13T11:59:00Z", ahora), true);
  assert.equal(vigente("2026-12-07T12:00:00Z", ahora), true);
  assert.equal(vigente("2026-12-06T11:59:00Z", ahora), false);
  assert.equal(vigente("not a date", ahora), false);
});

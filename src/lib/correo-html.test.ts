import assert from "node:assert/strict";
import { test } from "node:test";
import { htmlInvitacion } from "./correo-html";
import type { ContactoRef } from "./referentes";

const ct: ContactoRef = {
  id: "ref-p1",
  referente: { persona_id: "p1", nombre: "Ana <Ruiz>", rol_actual: "CTO", empresa: "X", coincidencia: "2019-01 – 2021-06", via: "directa", detalle_via: "", etapa: 0 },
  empresa: "Globex & Co",
  asunto: "Tell us about Leo M. at Globex & Co",
  cuerpo: "Hi Ana,\n\nI'm writing from Fast check about <your> time.\n\nOur assistant will ask a few questions.\n\nThanks a lot,\nThe Fast check team",
  preguntas: [],
  enviado: "2026-12-12T10:00:00.000Z",
  estado: "enviado",
  enlace: "https://fast.example/witness/abc?x=1&y=2",
};

test("the invitation HTML carries the text, the link as the one button, and the overlap", () => {
  const h = htmlInvitacion(ct);
  assert.match(h, /^<!DOCTYPE html>/);
  assert.match(h, /<h1[^>]*>Tell us about Leo M\. at Globex &amp; Co<\/h1>/);
  assert.match(h, /Hi Ana,/);
  assert.match(h, /Our assistant will ask a few questions\./);
  assert.match(h, /href="https:\/\/fast\.example\/witness\/abc\?x=1&amp;y=2"[^>]*>Answer the questions</);
  assert.match(h, /2019-01 – 2021-06/);
  assert.match(h, /Thanks a lot,<br>The Fast check team/);
  assert.doesNotMatch(h, /Demo redirect/);
});

test("everything from the data is escaped", () => {
  const h = htmlInvitacion(ct, { paraOriginal: { nombre: "Ana <Ruiz>", direccion: "ana@globex.com" } });
  assert.match(h, /Globex &amp; Co/);
  assert.match(h, /about &lt;your&gt; time/);
  assert.match(h, /meant for Ana &lt;Ruiz&gt; &lt;ana@globex\.com&gt;/);
  assert.doesNotMatch(h, /<your>|<Ruiz>/);
});

test("without a link there is no button", () => {
  assert.doesNotMatch(htmlInvitacion({ ...ct, enlace: undefined }), /Answer the questions/);
});

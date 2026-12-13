import assert from "node:assert/strict";
import { test } from "node:test";
import { ESPERA_MAX_MS, ESPERA_MIN_MS, esperaDe, respondeSolo, respuestaPendiente, sinDestinatarioReal } from "./auto-replies";
import type { ContactoRef } from "./referentes";

const T0 = Date.parse("2026-12-13T10:00:00.000Z");
const en = (ms: number) => new Date(T0 + ms).toISOString();

function contacto(id: string, extra: Partial<ContactoRef> = {}): ContactoRef {
  return {
    id,
    referente: { persona_id: id, nombre: id } as ContactoRef["referente"],
    empresa: "Marenta Hoteles",
    asunto: "",
    cuerpo: "",
    preguntas: [],
    enviado: en(0),
    estado: "enviado",
    email: { direccion: `${id}@marenta.example`, fuente: "deducido", nota: "" },
    envio: { estado: "enviado", a: "demo@nuestro.example", en: en(0) },
    ...extra,
  };
}

test("a redirected or outboxed message never reached the referee; one sent to their own address did", () => {
  assert.equal(sinDestinatarioReal(contacto("a")), true);
  assert.equal(sinDestinatarioReal(contacto("a", { envio: { estado: "en_bandeja", a: "a@marenta.example", en: en(0) } })), true);
  assert.equal(sinDestinatarioReal(contacto("a", { envio: { estado: "enviado", a: "A@Marenta.example ", en: en(0) } })), false);
  assert.equal(sinDestinatarioReal(contacto("a", { envio: { estado: "esperando_email" } })), false);
  assert.equal(sinDestinatarioReal(contacto("a", { envio: { estado: "fallido", a: "demo@nuestro.example", en: en(0) } })), false);
  assert.equal(sinDestinatarioReal(contacto("a", { envio: undefined })), false);
});

test("nobody answers for a referee we phone, a draft, or one who already replied", () => {
  assert.equal(respondeSolo(contacto("a")), true);
  assert.equal(respondeSolo(contacto("a", { llamada: { estado: "llamando", a: "+34 ··· ··· 901", en: en(0) } })), false);
  assert.equal(respondeSolo(contacto("a", { llamada: { estado: "sin_respuesta", a: "+34 ··· ··· 901", en: en(0) } })), false);
  assert.equal(respondeSolo(contacto("a", { estado: "borrador" })), false);
  assert.equal(respondeSolo(contacto("a", { estado: "respondido" })), false);
});

test("each referee takes between 20 and 30 seconds, always the same", () => {
  for (const id of ["ref-R106", "ref-R097", "ref-R186", "ref-nova:abc"]) {
    const e = esperaDe(contacto(id));
    assert.ok(e >= ESPERA_MIN_MS && e <= ESPERA_MAX_MS, `${id}: ${e}`);
    assert.equal(esperaDe(contacto(id)), e);
  }
});

test("replies come one at a time: the first after its wait, the next after the reply before it", () => {
  const a = contacto("ref-a");
  const b = contacto("ref-b");
  const c = { referentes: [a, b] };
  assert.equal(respuestaPendiente(c, T0 + esperaDe(a) - 1), null);
  assert.equal(respuestaPendiente(c, T0 + esperaDe(a))?.id, "ref-a");

  // a answered 25 s in: b waits its own time from then, not from when its message went out.
  const respondida = { ...a, estado: "respondido" as const, respuesta: { texto: "…", origen: "simulada" as const, en: en(25_000) } };
  const despues = { referentes: [respondida, b] };
  assert.equal(respuestaPendiente(despues, T0 + 25_000 + esperaDe(b) - 1), null);
  assert.equal(respuestaPendiente(despues, T0 + 25_000 + esperaDe(b))?.id, "ref-b");
});

test("a referee's own answer doesn't delay the others, and the one on the phone is skipped", () => {
  const llamado = contacto("ref-llamado", { llamada: { estado: "llamando", a: "+34 ··· ··· 901", en: en(0) } });
  const testigo = contacto("ref-t", { estado: "respondido", respuesta: { texto: "…", origen: "testigo", en: en(60_000) } });
  const b = contacto("ref-b");
  assert.equal(respuestaPendiente({ referentes: [llamado, testigo, b] }, T0 + esperaDe(b))?.id, "ref-b");
  assert.equal(respuestaPendiente({ referentes: [llamado, testigo] }, T0 + 600_000), null);
  assert.equal(respuestaPendiente({ referentes: null }, T0), null);
});

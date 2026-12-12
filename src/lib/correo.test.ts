import assert from "node:assert/strict";
import { test } from "node:test";
import { componerCorreo, configCorreo, decidirEnvio, enviarContacto, enviarPendientes, type Enviar } from "./correo";
import type { CandidatoPos } from "./positions";
import type { ContactoRef } from "./referentes";

const base = { RESEND_API_KEY: "re_test", CORREO_REMITENTE: "Hiring <hiring@example.com>" };

function contacto(over: Partial<ContactoRef> = {}): ContactoRef {
  return {
    id: "ref-p1",
    referente: { persona_id: "p1", nombre: "Ana Ruiz", rol_actual: "CTO", empresa: "X", coincidencia: "2019 – 2021", via: "directa", detalle_via: "", etapa: 0 },
    empresa: "Globex",
    asunto: "A quick question about your time at Globex",
    cuerpo: "Hi Ana,\n\n1. What was their role?",
    preguntas: [],
    enviado: "2026-12-12T10:00:00.000Z",
    estado: "enviado",
    email: { direccion: "ana@globex.com", fuente: "nova", nota: "" },
    ...over,
  };
}

/** A fake Resend that counts calls. */
function falso() {
  const llamadas: Parameters<Enviar>[] = [];
  const enviar: Enviar = async (...args) => {
    llamadas.push(args);
    return { id: `em_${llamadas.length}` };
  };
  return { llamadas, enviar };
}

test("without a key everything stays in the outbox", () => {
  const cfg = configCorreo({ CORREO_PERMITIDOS: "ana@globex.com" });
  assert.equal(decidirEnvio("ana@globex.com", cfg).modo, "bandeja");
});

test("only allowlisted addresses really go out, case and spaces ignored", () => {
  const cfg = configCorreo({ ...base, CORREO_PERMITIDOS: " Mate@Team.dev , ana@globex.com" });
  assert.deepEqual(decidirEnvio("mate@team.dev", cfg), { modo: "enviar", a: "mate@team.dev", original: "mate@team.dev", redirigido: false });
  assert.equal(decidirEnvio("ANA@globex.com ", cfg).modo, "enviar");
  const fuera = decidirEnvio("stranger@elsewhere.com", cfg);
  assert.equal(fuera.modo, "bandeja");
  assert.equal(fuera.a, "stranger@elsewhere.com");
});

test("an empty allowlist sends nothing", () => {
  assert.equal(decidirEnvio("ana@globex.com", configCorreo({ ...base, CORREO_PERMITIDOS: " , " })).modo, "bandeja");
});

test("no sender means outbox, even for allowlisted addresses", () => {
  const cfg = configCorreo({ RESEND_API_KEY: "re_test", CORREO_PERMITIDOS: "ana@globex.com" });
  assert.equal(decidirEnvio("ana@globex.com", cfg).modo, "bandeja");
});

test("redirect sends everything to our inbox with the real recipient in subject and body", () => {
  const cfg = configCorreo({ ...base, CORREO_REDIRIGIR: "demo@team.dev" });
  const d = decidirEnvio("stranger@elsewhere.com", cfg);
  assert.deepEqual(d, { modo: "enviar", a: "demo@team.dev", original: "stranger@elsewhere.com", redirigido: true });
  const correo = componerCorreo(contacto(), d as Extract<typeof d, { modo: "enviar" }>);
  assert.equal(correo.to, "demo@team.dev");
  assert.match(correo.subject, /stranger@elsewhere\.com/);
  assert.match(correo.text, /meant for Ana Ruiz <stranger@elsewhere\.com>/);
  assert.match(correo.text, /What was their role\?/);
});

test("a contact without an address waits for it, and goes out once it has one", async () => {
  const { llamadas, enviar } = falso();
  const cfg = configCorreo({ ...base, CORREO_PERMITIDOS: "ana@globex.com" });
  const esperando = await enviarContacto(contacto({ email: undefined }), "c1", { cfg, enviar });
  assert.deepEqual(esperando.envio, { estado: "esperando_email" });
  const sinDireccion = await enviarContacto({ ...esperando, email: { direccion: null, fuente: "web", nota: "nothing found" } }, "c1", { cfg, enviar });
  assert.equal(sinDireccion.envio?.estado, "esperando_email");
  assert.equal(llamadas.length, 0);

  const enviado = await enviarContacto({ ...esperando, email: { direccion: "ana@globex.com", fuente: "nova", nota: "" } }, "c1", { cfg, enviar });
  assert.equal(enviado.envio?.estado, "enviado");
  assert.equal(enviado.envio?.a, "ana@globex.com");
  assert.equal(enviado.envio?.id_proveedor, "em_1");
  assert.equal(llamadas.length, 1);
  assert.equal(llamadas[0][1].idempotencia, "ref-c1-ref-p1-2026-12-12T10:00:00.000Z");
});

test("never sent twice: sent, outbox and failed messages are left alone", async () => {
  const { llamadas, enviar } = falso();
  const cfg = configCorreo({ ...base, CORREO_PERMITIDOS: "ana@globex.com" });
  const c = { id: "c1", referentes: [contacto()] } as CandidatoPos;
  const una = await enviarPendientes(c, { cfg, enviar });
  const dos = await enviarPendientes(una, { cfg, enviar });
  const tres = await enviarPendientes({ ...dos, referentes: dos.referentes!.map((ct) => ({ ...ct, email: { direccion: "ana@globex.com", fuente: "web" as const, nota: "" } })) }, { cfg, enviar });
  assert.equal(llamadas.length, 1);
  assert.equal(tres.referentes![0].envio?.id_proveedor, "em_1");

  for (const estado of ["en_bandeja", "fallido"] as const) {
    const ct = contacto({ envio: { estado, a: "ana@globex.com" } });
    assert.equal(await enviarContacto(ct, "c1", { cfg, enviar }), ct);
  }
  assert.equal(llamadas.length, 1);
});

test("drafts and replied messages are never sent", async () => {
  const { llamadas, enviar } = falso();
  const cfg = configCorreo({ ...base, CORREO_PERMITIDOS: "ana@globex.com" });
  const c = { id: "c1", referentes: [contacto({ estado: "borrador" }), contacto({ id: "ref-p2", estado: "respondido" })] } as CandidatoPos;
  assert.equal(await enviarPendientes(c, { cfg, enviar }), c);
  assert.equal(llamadas.length, 0);
});

test("a non-allowlisted address goes to the outbox; a provider error is recorded as failed", async () => {
  const cfg = configCorreo({ ...base, CORREO_PERMITIDOS: "mate@team.dev" });
  const { llamadas, enviar } = falso();
  const bandeja = await enviarContacto(contacto(), "c1", { cfg, enviar });
  assert.equal(bandeja.envio?.estado, "en_bandeja");
  assert.equal(bandeja.envio?.a, "ana@globex.com");
  assert.equal(llamadas.length, 0);

  const roto: Enviar = async () => {
    throw new Error("Invalid from address");
  };
  const fallo = await enviarContacto(contacto({ email: { direccion: "mate@team.dev", fuente: "deducido", nota: "" } }), "c1", { cfg, enviar: roto });
  assert.deepEqual([fallo.envio?.estado, fallo.envio?.error], ["fallido", "Invalid from address"]);
});

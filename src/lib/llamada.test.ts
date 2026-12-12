import assert from "node:assert/strict";
import { test } from "node:test";
import type { Conversacion } from "./candidate-area";
import { configLlamada, leerLlamada, llamar, llamarPendientes, normalizarTelefono, ocultarTelefono, seguirLlamadas, sinLlamadas } from "./llamada";
import type { CandidatoPos } from "./positions";
import type { ContactoRef } from "./referentes";

const ct = {
  id: "r1",
  referente: { nombre: "Cristian", persona_id: "R201" },
  empresa: "Nova Talent",
  preguntas: [{ etapa: 3 }],
  estado: "enviado",
  enviado: "2026-12-12T10:00:00Z",
} as unknown as ContactoRef;
const otro = { ...ct, id: "r2", referente: { nombre: "Íñigo S.", persona_id: "R108" } } as unknown as ContactoRef;
const conv: Conversacion = { testigo: "Cristian", candidato: "Daniela C.", empresa: "Nova Talent", puesto: "Head of Customer Success", fechas: "2024-10 – 2026-02", coincidencia: "at Nova Talent", idioma: "es" };
const cfg = configLlamada({ ELEVENLABS_API_KEY: "k", ELEVENLABS_AGENT_ID: "a", ELEVENLABS_PHONE_NUMBER_ID: "pn" });
const numeros = async (ids: string[]) => new Map(ids.filter((i) => i === "R201").map((i) => [i, "+34600111222"]));

test("phone numbers as typed become E.164 and are shown hidden", () => {
  assert.equal(normalizarTelefono("600 11 12 22"), "+34600111222");
  assert.equal(normalizarTelefono("+34 600-111-222"), "+34600111222");
  assert.equal(normalizarTelefono("0044 (20) 7946 0958"), "+442079460958");
  assert.equal(normalizarTelefono("12345"), null);
  assert.equal(ocultarTelefono("+34600111222"), "+34 ··· ··· 222");
  assert.match(sinLlamadas(configLlamada({ ELEVENLABS_API_KEY: "k", ELEVENLABS_AGENT_ID: "a" }))!, /PHONE_NUMBER_ID/);
  assert.equal(sinLlamadas(cfg), null);
});

test("a call sends the agent the referee's facts and language; the number is kept hidden", async () => {
  let enviado: { url: string; cuerpo: Record<string, unknown> } | null = null;
  const pedir = (async (url: string, init: RequestInit) => {
    enviado = { url, cuerpo: JSON.parse(String(init.body)) };
    return Response.json({ success: true, conversation_id: "conv_1", callSid: "CA1" });
  }) as typeof fetch;
  const nuevo = await llamar(ct, conv, "+34600111222", { cfg, pedir, ahora: new Date("2026-12-12T11:00:00Z") });
  assert.equal(enviado!.url, "https://api.elevenlabs.io/v1/convai/twilio/outbound-call");
  assert.equal(enviado!.cuerpo.to_number, "+34600111222");
  assert.equal(enviado!.cuerpo.agent_phone_number_id, "pn");
  const datos = enviado!.cuerpo.conversation_initiation_client_data as { dynamic_variables: Record<string, string>; conversation_config_override: { agent: { language: string } } };
  assert.equal(datos.conversation_config_override.agent.language, "es");
  assert.equal(datos.dynamic_variables.testigo, "Cristian");
  assert.deepEqual(nuevo.llamada, { estado: "llamando", a: "+34 ··· ··· 222", en: "2026-12-12T11:00:00.000Z", conversacion: "conv_1" });
  assert.ok(!JSON.stringify(nuevo).includes("600111222"));
  await assert.rejects(llamar(nuevo, conv, "+34600111222", { cfg, pedir }), /already going on/);
  const rechazo = (async () => Response.json({ detail: { status: "invalid_api_key", message: "Invalid API key" } }, { status: 401 })) as unknown as typeof fetch;
  await assert.rejects(llamar(ct, conv, "+34600111222", { cfg, pedir: rechazo }), { message: "The call couldn't start: Invalid API key." });
});

test("only referees whose number we have are called, once; a call that can't start is recorded with why", async () => {
  const c = { id: "c1", referentes: [ct, otro] } as unknown as CandidatoPos;
  const llamadas: string[] = [];
  const pedir = (async (_url: string, init: RequestInit) => {
    llamadas.push(JSON.parse(String(init.body)).to_number);
    return Response.json({ success: true, conversation_id: "conv_1" });
  }) as typeof fetch;
  const despues = await llamarPendientes(c, () => conv, { cfg, pedir, telefonos: numeros });
  assert.deepEqual(llamadas, ["+34600111222"]);
  assert.equal(despues.referentes![0].llamada!.estado, "llamando");
  assert.equal(despues.referentes![1].llamada, undefined);
  // Asked again (polling): nobody is called twice.
  await llamarPendientes(despues, () => conv, { cfg, pedir, telefonos: numeros });
  assert.equal(llamadas.length, 1);

  const sinNumero = await llamarPendientes(c, () => conv, { cfg: configLlamada({}), pedir, telefonos: numeros });
  assert.deepEqual([sinNumero.referentes![0].llamada!.estado, sinNumero.referentes![0].llamada!.motivo], ["fallida", "The voice agent isn't set up on this server."]);
  // "Call again" after a failed call.
  const otraVez = await llamarPendientes(sinNumero, () => conv, { otraVez: "r1", cfg, pedir, telefonos: numeros });
  assert.equal(otraVez.referentes![0].llamada!.estado, "llamando");
  assert.equal(llamadas.length, 2);
});

const enCurso = { ...ct, llamada: { estado: "llamando" as const, a: "+34 ··· ··· 222", en: "2026-12-12T11:00:00Z", conversacion: "conv_1" } };

test("a finished call gives the transcript to read; a call nobody took gives the reason", () => {
  const ahora = Date.parse("2026-12-12T11:05:00Z");
  assert.equal(leerLlamada(enCurso, { status: "in-progress" }, ahora).llamada, enCurso.llamada);
  const hecha = leerLlamada(enCurso, {
    status: "done",
    transcript: [
      { role: "agent", message: "Hola Cristian" },
      { role: "user", message: "Sí, Daniela estaba en mi equipo, como Customer Success Manager." },
      { role: "agent", message: null },
    ],
    metadata: { call_duration_secs: 95, phone_call: { call_result: "answered" } },
  }, ahora);
  assert.equal(hecha.llamada.estado, "terminada");
  assert.equal(hecha.llamada.segundos, 95);
  assert.equal(hecha.texto, "Assistant: Hola Cristian\nCristian: Sí, Daniela estaba en mi equipo, como Customer Success Manager.");
  const buzon = leerLlamada(enCurso, { status: "done", transcript: [{ role: "agent", message: "Hola" }], metadata: { phone_call: { call_result: "voicemail" } } }, ahora);
  assert.deepEqual([buzon.llamada.estado, buzon.llamada.motivo, buzon.texto], ["sin_respuesta", "It went to voicemail.", null]);
  assert.equal(leerLlamada(enCurso, { status: "done", transcript: [{ role: "agent", message: "Hola" }] }, ahora).llamada.estado, "sin_respuesta");
  assert.equal(leerLlamada(enCurso, { status: "failed", metadata: { error: { reason: "Twilio error" } } }, ahora).llamada.motivo, "Twilio error");
  assert.equal(leerLlamada(enCurso, { status: "processing" }, Date.parse("2026-12-12T11:30:00Z")).llamada.estado, "fallida");
});

test("following calls reads each live one once and hands a finished transcript to the reply reader", async () => {
  const c = { id: "c1", referentes: [enCurso, otro] } as unknown as CandidatoPos;
  const pedidas: string[] = [];
  const pedir = (async (url: string) => {
    pedidas.push(url);
    return Response.json({ status: "done", transcript: [{ role: "user", message: "Sí, es correcto." }], metadata: { phone_call: { call_result: "answered" } } });
  }) as typeof fetch;
  const respuestas: string[] = [];
  const fin = await seguirLlamadas(c, async (x, id, texto) => {
    respuestas.push(`${id}: ${texto}`);
    return x;
  }, { cfg, pedir });
  assert.deepEqual(pedidas, ["https://api.elevenlabs.io/v1/convai/conversations/conv_1"]);
  assert.deepEqual(respuestas, ["r1: Cristian: Sí, es correcto."]);
  assert.equal(fin.referentes![0].llamada!.estado, "terminada");
});

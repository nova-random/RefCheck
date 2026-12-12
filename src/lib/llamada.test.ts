import assert from "node:assert/strict";
import { test } from "node:test";
import type { Conversacion } from "./candidate-area";
import { configLlamada, decidirLlamada, leerLlamada, llamar, normalizarTelefono, seguirLlamadas } from "./llamada";
import type { CandidatoPos } from "./positions";
import type { ContactoRef } from "./referentes";

const ct = {
  id: "r1",
  referente: { nombre: "Claudia Pérez" },
  empresa: "Motoria",
  preguntas: [{ etapa: 0 }],
  estado: "enviado",
  enviado: "2026-12-12T10:00:00Z",
} as unknown as ContactoRef;
const conv: Conversacion = { testigo: "Claudia Pérez", candidato: "Diego S.", empresa: "Motoria", puesto: "Data analyst", fechas: "2021 – 2023", coincidencia: "at Motoria", idioma: "en" };
const cfg = configLlamada({ ELEVENLABS_API_KEY: "k", ELEVENLABS_AGENT_ID: "a", ELEVENLABS_PHONE_NUMBER_ID: "pn", LLAMADA_PERMITIDOS: "+34 600 111 222" });

test("phone numbers as typed become E.164; nine digits alone are Spanish", () => {
  assert.equal(normalizarTelefono("600 11 12 22"), "+34600111222");
  assert.equal(normalizarTelefono("+34 600-111-222"), "+34600111222");
  assert.equal(normalizarTelefono("0044 (20) 7946 0958"), "+442079460958");
  assert.equal(normalizarTelefono("12345"), null);
  assert.equal(normalizarTelefono("call me"), null);
});

test("only allowed numbers ring, unless every call goes to our demo phone", () => {
  assert.deepEqual(decidirLlamada("+34600111222", cfg), { modo: "llamar", a: "+34600111222", redirigido: false });
  assert.equal(decidirLlamada("+34699999999", cfg).modo, "no");
  const demo = configLlamada({ ELEVENLABS_API_KEY: "k", ELEVENLABS_AGENT_ID: "a", ELEVENLABS_PHONE_NUMBER_ID: "pn", LLAMADA_REDIRIGIR: "611 222 333" });
  assert.deepEqual(decidirLlamada("+34699999999", demo), { modo: "llamar", a: "+34611222333", redirigido: true });
  assert.match((decidirLlamada("+34600111222", configLlamada({ ELEVENLABS_API_KEY: "k", ELEVENLABS_AGENT_ID: "a" })) as { motivo: string }).motivo, /PHONE_NUMBER_ID/);
});

test("starting a call sends the agent the referee's facts and language, and remembers the conversation", async () => {
  let enviado: { url: string; cuerpo: Record<string, unknown> } | null = null;
  const pedir = (async (url: string, init: RequestInit) => {
    enviado = { url, cuerpo: JSON.parse(String(init.body)) };
    return Response.json({ success: true, conversation_id: "conv_1", callSid: "CA1" });
  }) as typeof fetch;
  const nuevo = await llamar(ct, conv, "600 111 222", { cfg, pedir, ahora: new Date("2026-12-12T11:00:00Z") });
  assert.equal(enviado!.url, "https://api.elevenlabs.io/v1/convai/twilio/outbound-call");
  assert.equal(enviado!.cuerpo.to_number, "+34600111222");
  assert.equal(enviado!.cuerpo.agent_phone_number_id, "pn");
  const datos = enviado!.cuerpo.conversation_initiation_client_data as { dynamic_variables: Record<string, string>; conversation_config_override: { agent: { language: string } } };
  assert.equal(datos.conversation_config_override.agent.language, "en");
  assert.equal(datos.dynamic_variables.testigo, "Claudia Pérez");
  assert.deepEqual(nuevo.llamada, { estado: "llamando", a: "+34600111222", en: "2026-12-12T11:00:00.000Z", conversacion: "conv_1" });
  assert.equal(nuevo.telefono, "+34600111222");
  await assert.rejects(llamar(nuevo, conv, "600 111 222", { cfg, pedir }), /already going on/);
  await assert.rejects(llamar(ct, conv, "699 999 999", { cfg, pedir }), /LLAMADA_PERMITIDOS/);
  const rechazo = (async () => Response.json({ detail: { status: "invalid_api_key", message: "Invalid API key" } }, { status: 401 })) as unknown as typeof fetch;
  await assert.rejects(llamar(ct, conv, "600 111 222", { cfg, pedir: rechazo }), { message: "The call couldn't start: Invalid API key." });
});

const enCurso = { ...ct, llamada: { estado: "llamando" as const, a: "+34600111222", en: "2026-12-12T11:00:00Z", conversacion: "conv_1" } };

test("a finished call gives the transcript to read; a call nobody took gives the reason", () => {
  const ahora = Date.parse("2026-12-12T11:05:00Z");
  assert.equal(leerLlamada(enCurso, { status: "in-progress" }, ahora).llamada, enCurso.llamada);
  const hecha = leerLlamada(enCurso, {
    status: "done",
    transcript: [
      { role: "agent", message: "Hola Claudia" },
      { role: "user", message: "Sí, trabajamos juntos en Motoria." },
      { role: "agent", message: null },
    ],
    metadata: { call_duration_secs: 95, phone_call: { call_result: "answered" } },
  }, ahora);
  assert.equal(hecha.llamada.estado, "terminada");
  assert.equal(hecha.llamada.segundos, 95);
  assert.equal(hecha.texto, "Assistant: Hola Claudia\nClaudia Pérez: Sí, trabajamos juntos en Motoria.");
  const buzon = leerLlamada(enCurso, { status: "done", transcript: [{ role: "agent", message: "Hola" }], metadata: { phone_call: { call_result: "voicemail" } } }, ahora);
  assert.deepEqual([buzon.llamada.estado, buzon.llamada.motivo, buzon.texto], ["sin_respuesta", "It went to voicemail.", null]);
  assert.equal(leerLlamada(enCurso, { status: "done", transcript: [{ role: "agent", message: "Hola" }] }, ahora).llamada.estado, "sin_respuesta");
  assert.equal(leerLlamada(enCurso, { status: "failed", metadata: { error: { reason: "Twilio error" } } }, ahora).llamada.motivo, "Twilio error");
  assert.equal(leerLlamada(enCurso, { status: "processing" }, Date.parse("2026-12-12T11:30:00Z")).llamada.estado, "fallida");
});

test("following calls reads each live one once and hands a finished transcript to the reply reader", async () => {
  const c = { id: "c1", referentes: [enCurso, { ...ct, id: "r2" }] } as unknown as CandidatoPos;
  const pedidas: string[] = [];
  const pedir = (async (url: string) => {
    pedidas.push(url);
    return Response.json({ status: "done", transcript: [{ role: "user", message: "Yes, it's right." }], metadata: { phone_call: { call_result: "answered" } } });
  }) as typeof fetch;
  const respuestas: string[] = [];
  const fin = await seguirLlamadas(c, async (x, id, texto) => {
    respuestas.push(`${id}: ${texto}`);
    return x;
  }, { cfg, pedir });
  assert.deepEqual(pedidas, ["https://api.elevenlabs.io/v1/convai/conversations/conv_1"]);
  assert.deepEqual(respuestas, ["r1: Claudia Pérez: Yes, it's right."]);
  assert.equal(fin.referentes![0].llamada!.estado, "terminada");
});

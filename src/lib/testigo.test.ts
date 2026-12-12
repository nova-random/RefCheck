import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { verificar } from "./checks";
import { cuerpoConEnlace } from "./correo";
import type { CandidatoPos, Posicion } from "./positions";
import { aprobarReferentes, preguntarReferentes, responderReferente } from "./referentes-servidor";
import { firmarToken, fusionarRespuestas, leerToken, ponerEnlaces } from "./testigo";

const verdad = JSON.parse(readFileSync(path.join(process.cwd(), "data", "cvs", "verdad.json"), "utf8")) as {
  id: string;
  persona_id: string;
  claims: CandidatoPos["claims"];
}[];

async function aprobado(id: string): Promise<CandidatoPos> {
  const e = verdad.find((x) => x.id === id)!;
  const c = {
    id, nombre: e.claims!.nombre, titular: null, ciudad: null, personaId: e.persona_id, fuente: "ejemplo", fichero: null,
    estado: "listo", error: null, claims: e.claims, resultado: verificar(e.claims!, e.persona_id), texto: null,
    mentiras: null, autorizacion: "no", creado: "2026-12-12",
  } as CandidatoPos;
  const pos = { id: "p", titulo: "Test", requisitos: [], candidatos: [c] } as unknown as Posicion;
  return aprobarReferentes(await preguntarReferentes(c, pos, "Acme"));
}

test("a signed link says which message it is about, and can't be forged or edited", () => {
  const t = firmarToken({ p: "pos-1", c: "cand 2", r: "ref-x" }, "k1")!;
  assert.deepEqual(leerToken(t, "k1"), { p: "pos-1", c: "cand 2", r: "ref-x" });
  assert.equal(leerToken(t, "otra"), null);
  const [datos, firma] = t.split(".");
  const otros = Buffer.from(JSON.stringify(["pos-1", "cand 2", "ref-y"])).toString("base64url");
  assert.equal(leerToken(`${otros}.${firma}`, "k1"), null);
  assert.equal(leerToken(`${datos}.`, "k1"), null);
  assert.equal(leerToken("demo", "k1"), null);
  assert.equal(firmarToken({ p: "a", c: "b", r: "c" }, null), null);
});

test("approved messages get their link, drafts don't, and the email carries it before the sign-off", async () => {
  const c = ponerEnlaces(await aprobado("demo-adornado"), "pos-1", "https://app.example");
  assert.ok(c.referentes!.length > 0);
  for (const ct of c.referentes!) {
    assert.match(ct.enlace!, /^https:\/\/app\.example\/witness\/[\w-]+\.[\w-]+$/);
    assert.deepEqual(leerToken(ct.enlace!.split("/witness/")[1]), { p: "pos-1", c: c.id, r: ct.id });
    const cuerpo = cuerpoConEnlace(ct);
    assert.ok(cuerpo.indexOf(ct.enlace!) < cuerpo.indexOf("Thanks a lot,"));
  }
  // Idempotent: links don't change.
  assert.deepEqual(ponerEnlaces(c, "pos-1", "https://otra"), c);
  const borrador = { ...c, referentes: c.referentes!.map((ct) => ({ ...ct, estado: "borrador" as const, enlace: undefined })) };
  assert.equal(ponerEnlaces(borrador, "pos-1", "https://app.example"), borrador);
});

test("a link made on localhost is made again from the public address, and only then", async () => {
  const local = ponerEnlaces(await aprobado("demo-adornado"), "pos-1", "http://localhost:3000");
  assert.match(local.referentes![0].enlace!, /^http:\/\/localhost:3000\/witness\//);
  assert.deepEqual(ponerEnlaces(local, "pos-1", "http://localhost:3001"), local);
  const publico = ponerEnlaces(local, "pos-1", "https://app.example");
  for (const ct of publico.referentes!) assert.match(ct.enlace!, /^https:\/\/app\.example\/witness\//);
});

test("a referee's chat answers are read one by one and marked as theirs", async () => {
  const c = await aprobado("demo-falso");
  const ct = c.referentes![0];
  const respuestas = ct.preguntas.map((_, k) => (k === 0 ? "No, that was never their title, they were a junior analyst." : null));
  const r = (await responderReferente(c, ct.id, "1. …", { origen: "testigo", porPregunta: respuestas })).referentes!.find((x) => x.id === ct.id)!;
  assert.equal(r.estado, "respondido");
  assert.equal(r.respuesta?.origen, "testigo");
  assert.equal(r.preguntas[0].respuesta?.clasificacion, "contradice");
  for (const p of r.preguntas.slice(1)) assert.equal(p.respuesta?.clasificacion, "no_sabe");
});

test("the browser's copy picks up the referee's reply from the server, only for the same round", async () => {
  const navegador = await aprobado("demo-adornado");
  const ct = navegador.referentes![0];
  const servidor = await responderReferente(navegador, ct.id, "Yes, correct.", { origen: "testigo" });
  const f = fusionarRespuestas(navegador, servidor);
  assert.equal(f.referentes![0].respuesta?.origen, "testigo");
  // A reply typed or simulated in the room is the browser's business, not merged.
  assert.equal(fusionarRespuestas(navegador, await responderReferente(navegador, ct.id, "Yes.")), navegador);
  // A new round (asked again) isn't answered by the old one.
  const otraRonda = { ...navegador, referentes: navegador.referentes!.map((x) => ({ ...x, enviado: "2027-01-01T00:00:00.000Z" })) };
  assert.equal(fusionarRespuestas(otraRonda, servidor), otraRonda);
});

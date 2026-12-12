import assert from "node:assert/strict";
import { test } from "node:test";
import { nombreLinea, referenciasTexto } from "./informe-texto";
import { informePdf } from "./pdf";
import type { CandidatoPos } from "./positions";
import type { ContactoRef } from "./referentes";
import type { CvClaims } from "./types";

const latin1 = (b: Uint8Array) => Buffer.from(b).toString("latin1");

test("the PDF is well formed: header, every xref offset points at its object, trailer", () => {
  const pdf = latin1(informePdf({ titulo: "Begoña L.", resumen: ["Candidate for Backend"], secciones: [{ titulo: "CV lines", lineas: ["- A line"] }] }, { pie: "pie" }));
  assert.ok(pdf.startsWith("%PDF-1.4"));
  assert.ok(pdf.trimEnd().endsWith("%%EOF"));
  const xref = Number(/startxref\n(\d+)/.exec(pdf)![1]);
  assert.equal(pdf.slice(xref, xref + 4), "xref");
  const offsets = [...pdf.slice(xref).matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]));
  offsets.forEach((o, i) => assert.ok(pdf.startsWith(`${i + 1} 0 obj`, o), `object ${i + 1}`));
});

test("Spanish text goes in as WinAnsi, unknown symbols are replaced, parentheses escaped", () => {
  const pdf = latin1(informePdf({ titulo: "Begoña – “Ok” (sí) → ✓", resumen: [], secciones: [] }, { pie: "" }));
  assert.ok(pdf.includes("(Bego\xf1a \x96 \x93Ok\x94 \\(s\xed\\) -> v)"));
});

test("a long report breaks into several pages, each numbered", () => {
  const lineas = Array.from({ length: 200 }, (_, i) => `- Line ${i} with enough words to be a realistic line of the report`);
  const pdf = latin1(informePdf({ titulo: "Long", resumen: [], secciones: [{ titulo: "Lines", lineas }] }, { pie: "pie" }));
  const paginas = Number(/\/Count (\d+)/.exec(pdf)![1]);
  assert.ok(paginas >= 3);
  assert.ok(pdf.includes(`(${paginas} / ${paginas})`));
});

const claims = {
  nombre: "Ana",
  titular: null,
  ciudad: null,
  anos_experiencia_declarados: 12,
  experiencias: [{ empresa: "Indarta", puesto: "Backend developer", inicio: "2022-09", fin: null }],
  formacion: ["Grado en Informática"],
  logros: ["Led the migration"],
  certificaciones: ["AWS Solutions Architect"],
} as unknown as CvClaims;

test("claim ids read as the CV's own words", () => {
  assert.equal(nombreLinea("e0-role", claims), "Backend developer at Indarta");
  assert.equal(nombreLinea("e0-dates", claims), "Indarta: 2022-09 – now");
  assert.equal(nombreLinea("e0-co", claims), "Worked at Indarta");
  assert.equal(nombreLinea("cert-0", claims), "AWS Solutions Architect");
  assert.equal(nombreLinea("logro-0", claims), "Led the migration");
  assert.equal(nombreLinea("years", claims), "12 years of experience");
  assert.equal(nombreLinea("e9-role", claims), "e9-role");
});

test("the reference check says where each email went and how each answer was read", () => {
  const ct = {
    id: "ref-1",
    referente: { nombre: "Claudia P." },
    empresa: "Motoria",
    estado: "respondido",
    preguntas: [{ afirmacion: "Directora de marketing", respuesta: { clasificacion: "contradice", cita: "She was in HR" } }],
    email: { direccion: "claudia.p@motoria.com", fuente: "deducido", nota: "" },
    envio: { estado: "enviado", a: "demo@example.com", en: "2026-12-12T17:25:00.000Z" },
    respuesta: { texto: "She was in HR", origen: "testigo", en: "2026-12-12T17:40:00.000Z" },
    enlace: "https://example.com/witness/x",
  } as unknown as ContactoRef;
  const lineas = referenciasTexto({ autorizacion: "si", referentes: [ct] } as unknown as CandidatoPos).join("\n");
  assert.match(lineas, /Claudia P\., overlapped at Motoria: answered on 2026-12-12 17:40/);
  assert.match(lineas, /sent on 2026-12-12 17:25 to demo@example\.com instead of their own address, claudia\.p@motoria\.com \(guessed/);
  assert.match(lineas, /Directora de marketing: Contradicts — “She was in HR”/);
  assert.doesNotMatch(lineas, /witness/, "answered: no link");
});

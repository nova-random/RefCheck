import assert from "node:assert/strict";
import { test } from "node:test";
import { nombreLinea, referenciasTexto } from "./informe-texto";
import { demo } from "../app/candidate-profile/data";
import { informePdf } from "./informe-pdf";
import { ANCHOS, fluir, hex, Lienzo } from "./pdf";
import type { CandidatoPos } from "./positions";
import type { ContactoRef } from "./referentes";
import type { CvClaims } from "./types";

const latin1 = (b: Uint8Array) => Buffer.from(b).toString("latin1");

function bienFormado(pdf: string) {
  assert.ok(pdf.startsWith("%PDF-1.4"));
  assert.ok(pdf.trimEnd().endsWith("%%EOF"));
  const xref = Number(/startxref\n(\d+)/.exec(pdf)![1]);
  assert.equal(pdf.slice(xref, xref + 4), "xref");
  const offsets = [...pdf.slice(xref).matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]));
  offsets.forEach((o, i) => assert.ok(pdf.startsWith(`${i + 1} 0 obj`, o), `object ${i + 1}`));
}

test("the font width tables cover ASCII 32–126", () => {
  assert.equal(ANCHOS.F1.length, 95);
  assert.equal(ANCHOS.F2.length, 95);
});

test("Spanish text goes in as WinAnsi, unknown symbols are replaced, parentheses escaped", () => {
  const lz = new Lienzo();
  lz.texto(10, 10, "Begoña – “Ok” (sí) → ✓", { tam: 10, tinta: hex("#111316") });
  const pdf = latin1(lz.archivo({ titulo: "t" }));
  bienFormado(pdf);
  assert.ok(pdf.includes("(Bego\xf1a \x96 \x93Ok\x94 \\(s\xed\\) -> v)"));
});

test("text wraps within the width, in runs of different styles", () => {
  const tinta = hex("#111316");
  const lineas = fluir([{ t: "Critical ", tam: 8, fuente: "F2", tinta }, { t: "word ".repeat(40), tam: 9, tinta }], 200);
  assert.ok(lineas.length > 1);
  for (const l of lineas) assert.ok(l.ancho <= 200);
  assert.equal(lineas[0].piezas[0].t.trim(), "Critical");
});

test("the report has the page's sections, and a long one breaks into pages", () => {
  const pdf = latin1(informePdf(demo, demo.guide));
  bienFormado(pdf);
  for (const t of ["CV verification report", "Summary", "Claims", "Interview guide", "CV says", "We found", "Evidence"]) assert.ok(pdf.includes(`(${t}`), t);
  assert.ok(pdf.includes(`/Title (Verification report: ${demo.candidate.name}`));
  const paginas = Number(/\/Count (\d+)/.exec(pdf)![1]);
  assert.ok(paginas >= 2, `${paginas} pages`);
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

test("the middle dot is measured as Helvetica draws it", () => {
  const tinta = hex("#111316");
  const [l] = fluir([{ t: "a · b", tam: 10, tinta }], 500);
  assert.equal(Math.round(l.ancho * 100), Math.round(((556 + 278 + 278 + 278 + 556) * 10) / 10));
});

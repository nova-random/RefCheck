// A small PDF writer for plain text reports: A4 pages, Helvetica, wrapped lines, page numbers. No dependency and no
// fonts to ship: it uses the PDF standard fonts with WinAnsi encoding, which covers Spanish and the usual
// punctuation (anything else is written without its accent, or as "?"). Used for the verification report the MCP
// server hands out (lib/informe-texto.ts).
import type { Informe } from "./informe-texto";

const ANCHO = 595.28;
const ALTO = 841.89;
const MARGEN = 56;
const UTIL = ANCHO - 2 * MARGEN;

// Helvetica advance widths (1/1000 em) for ASCII 32–126, from the standard AFM.
const ANCHOS = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584,
  584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667,
  611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500,
  722, 500, 500, 500, 334, 260, 334, 584,
];

// Characters outside Latin-1 that WinAnsi still has.
const WIN: Record<string, number> = {
  "€": 0x80, "‚": 0x82, "„": 0x84, "…": 0x85, "‘": 0x91, "’": 0x92, "“": 0x93, "”": 0x94, "•": 0x95, "–": 0x96, "—": 0x97, "™": 0x99,
};
const SUSTITUTOS: Record<string, string> = { "→": "->", "←": "<-", "✓": "v", "✕": "x", "≈": "~", " ": " " };

/** Text as WinAnsi bytes, one char per byte (so the PDF string's length is its size in bytes). */
function winAnsi(s: string): string {
  let out = "";
  for (const ch of s) {
    const sub = SUSTITUTOS[ch];
    if (sub) out += sub;
    else if (WIN[ch]) out += String.fromCharCode(WIN[ch]);
    else if (ch.charCodeAt(0) < 256 && ch.charCodeAt(0) >= 32) out += ch;
    else {
      const base = ch.normalize("NFD").replace(/\p{M}/gu, "");
      out += base.length === 1 && base.charCodeAt(0) < 128 ? base : "?";
    }
  }
  return out;
}

function anchoCar(c: string): number {
  const n = c.charCodeAt(0);
  if (n >= 32 && n <= 126) return ANCHOS[n - 32];
  if (n === 0x96 || n === 0x95) return 556;
  if (n === 0x97 || n === 0x85) return 1000;
  if (n >= 0x91 && n <= 0x94) return 333;
  const base = c.normalize("NFD").charAt(0);
  const b = base.charCodeAt(0);
  return b >= 32 && b <= 126 ? ANCHOS[b - 32] : 556;
}

/** Width in points of WinAnsi text at this size; bold is about 7% wider. */
function ancho(s: string, tam: number, negrita: boolean) {
  let t = 0;
  for (const c of s) t += anchoCar(c);
  return (t * tam * (negrita ? 1.07 : 1)) / 1000;
}

function partir(s: string, tam: number, negrita: boolean, max: number): string[] {
  const palabras = s.split(/ +/);
  const lineas: string[] = [];
  let actual = "";
  for (const p of palabras) {
    const prueba = actual ? `${actual} ${p}` : p;
    if (ancho(prueba, tam, negrita) <= max || !actual) actual = prueba;
    else {
      lineas.push(actual);
      actual = p;
    }
    // A single word longer than the line: cut it.
    while (ancho(actual, tam, negrita) > max && actual.length > 1) {
      let i = actual.length - 1;
      while (i > 1 && ancho(actual.slice(0, i), tam, negrita) > max) i--;
      lineas.push(actual.slice(0, i));
      actual = actual.slice(i);
    }
  }
  if (actual) lineas.push(actual);
  return lineas;
}

const escapar = (s: string) => s.replace(/[\\()]/g, (c) => `\\${c}`);

interface Trazo {
  texto: string;
  x: number;
  tam: number;
  negrita: boolean;
  gris?: boolean;
}

/** Lays the report out on A4 pages and returns the PDF file. */
export function informePdf(informe: Informe, { pie }: { pie: string }): Uint8Array {
  const paginas: { y: number; t: Trazo }[][] = [[]];
  let y = ALTO - MARGEN;

  const sitio = (alto: number) => {
    if (y - alto < MARGEN + 20) {
      paginas.push([]);
      y = ALTO - MARGEN;
    }
  };
  const escribir = (texto: string, { tam, negrita = false, gris = false, sangria = 0, colgante = 0, antes = 0, interlineado = 1.35 }: {
    tam: number;
    negrita?: boolean;
    gris?: boolean;
    sangria?: number;
    colgante?: number;
    antes?: number;
    interlineado?: number;
  }) => {
    const lineas = partir(winAnsi(texto), tam, negrita, UTIL - sangria - colgante);
    y -= antes;
    lineas.forEach((l, i) => {
      sitio(tam * interlineado);
      y -= tam * interlineado;
      paginas[paginas.length - 1].push({ y, t: { texto: l, x: MARGEN + sangria + (i ? colgante : 0), tam, negrita, gris } });
    });
  };

  escribir(informe.titulo, { tam: 18, negrita: true, interlineado: 1.25 });
  informe.resumen.forEach((r, i) => escribir(r, { tam: 10.5, gris: i === 0, antes: i === 0 ? 4 : 1 }));
  for (const s of informe.secciones) {
    sitio(60);
    escribir(s.titulo, { tam: 12.5, negrita: true, antes: 16 });
    y -= 2;
    for (const l of s.lineas) {
      const sangria = (/^ */.exec(l)?.[0].length ?? 0) * 6;
      const vineta = /^\s*[-·] /.test(l);
      escribir(l.trim(), { tam: 9.5, sangria, colgante: vineta ? 8 : 0, antes: sangria ? 0 : 2 });
    }
  }

  // —— the file ——
  const objetos: string[] = [];
  const obj = (cuerpo: string) => {
    objetos.push(cuerpo);
    return objetos.length;
  };
  const fuente = obj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  const fuenteNegrita = obj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
  const raizPaginas = obj(""); // filled in below, once the pages exist
  const ids: number[] = [];
  const piePdf = winAnsi(pie);
  paginas.forEach((trazos, n) => {
    const partes = trazos.map(
      ({ y: ty, t }) => `BT /${t.negrita ? "F2" : "F1"} ${t.tam} Tf ${t.gris ? "0.42 0.42 0.45" : "0.07 0.07 0.09"} rg ${t.x.toFixed(2)} ${ty.toFixed(2)} Td (${escapar(t.texto)}) Tj ET`,
    );
    const numero = `${n + 1} / ${paginas.length}`;
    partes.push(
      `0.85 0.85 0.87 RG 0.5 w ${MARGEN} ${MARGEN - 4} m ${ANCHO - MARGEN} ${MARGEN - 4} l S`,
      `BT /F1 8 Tf 0.42 0.42 0.45 rg ${MARGEN} ${MARGEN - 18} Td (${escapar(piePdf)}) Tj ET`,
      `BT /F1 8 Tf 0.42 0.42 0.45 rg ${(ANCHO - MARGEN - ancho(numero, 8, false)).toFixed(2)} ${MARGEN - 18} Td (${numero}) Tj ET`,
    );
    const contenido = partes.join("\n");
    const flujo = obj(`<< /Length ${contenido.length} >>\nstream\n${contenido}\nendstream`);
    ids.push(
      obj(
        `<< /Type /Page /Parent ${raizPaginas} 0 R /MediaBox [0 0 ${ANCHO} ${ALTO}] /Resources << /Font << /F1 ${fuente} 0 R /F2 ${fuenteNegrita} 0 R >> >> /Contents ${flujo} 0 R >>`,
      ),
    );
  });
  objetos[raizPaginas - 1] = `<< /Type /Pages /Kids [${ids.map((i) => `${i} 0 R`).join(" ")}] /Count ${ids.length} >>`;
  const info = obj(`<< /Title (${escapar(winAnsi(informe.titulo))}) /Producer (Fast check) >>`);
  const catalogo = obj(`<< /Type /Catalog /Pages ${raizPaginas} 0 R >>`);

  let pdf = "%PDF-1.4\n%\xe2\xe3\xcf\xd3\n";
  const offsets: number[] = [];
  objetos.forEach((cuerpo, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${cuerpo}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  pdf += `trailer\n<< /Size ${objetos.length + 1} /Root ${catalogo} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Uint8Array.from(pdf, (c) => c.charCodeAt(0));
}

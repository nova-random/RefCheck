// A small PDF writer: A4 pages with text, lines and (rounded) boxes. No dependency and no fonts to ship: it uses
// the PDF standard fonts (Helvetica with WinAnsi encoding, which covers Spanish and the usual punctuation; anything
// else is written without its accent, or as "?"), plus ZapfDingbats and Symbol for the status marks. Used for the
// candidate's verification report (lib/informe-pdf.ts). Coordinates are in points from the page's top-left corner.

export const ANCHO = 595.28;
export const ALTO = 841.89;

export type Rgb = readonly [number, number, number];
export const hex = (h: string): Rgb => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as unknown as Rgb;
/** `a` over `b` with this opacity. */
export const mezcla = (a: Rgb, b: Rgb, opacidad: number): Rgb => a.map((v, i) => v * opacidad + b[i] * (1 - opacidad)) as unknown as Rgb;

/** Helvetica, Helvetica-Bold, ZapfDingbats, Symbol. */
export type Fuente = "F1" | "F2" | "F3" | "F4";

// Advance widths (1/1000 em) for ASCII 32–126, from the standard AFMs.
// prettier-ignore
export const ANCHOS: Record<"F1" | "F2", number[]> = {
  F1: [
    278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584,
    584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667,
    611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500,
    722, 500, 500, 500, 334, 260, 334, 584,
  ],
  F2: [
    278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584,
    584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667,
    611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556,
    778, 556, 556, 500, 389, 280, 389, 584,
  ],
};
/** The few ZapfDingbats / Symbol glyphs the report uses, by their code. */
const ANCHOS_SIMBOLO: Record<string, number> = { "3": 760, "5": 767, "\xbb": 549 };

// Characters outside Latin-1 that WinAnsi still has.
const WIN: Record<string, number> = {
  "€": 0x80, "‚": 0x82, "„": 0x84, "…": 0x85, "‘": 0x91, "’": 0x92, "“": 0x93, "”": 0x94, "•": 0x95, "–": 0x96, "—": 0x97, "™": 0x99,
};
const SUSTITUTOS: Record<string, string> = { "→": "->", "←": "<-", "✓": "v", "✕": "x", "≈": "~", " ": " " };

/** Text as WinAnsi bytes, one char per byte (so the PDF string's length is its size in bytes). */
export function winAnsi(s: string): string {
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

// Latin-1 punctuation and symbols, from the Helvetica AFM (the bold weight is close enough).
const LATIN1: Record<number, number> = {
  0x80: 556, 0x99: 1000, 0xa0: 278, 0xa1: 333, 0xa9: 737, 0xaa: 370, 0xab: 556, 0xae: 737, 0xb0: 400, 0xb7: 278, 0xba: 365, 0xbb: 556, 0xbf: 611,
};

function anchoCar(c: string, f: "F1" | "F2"): number {
  const n = c.charCodeAt(0);
  if (n >= 32 && n <= 126) return ANCHOS[f][n - 32];
  if (n === 0x96 || n === 0x95) return 556;
  if (n === 0x97 || n === 0x85) return 1000;
  if (n >= 0x91 && n <= 0x94) return f === "F2" ? 500 : 333;
  if (LATIN1[n]) return LATIN1[n];
  const b = c.normalize("NFD").charCodeAt(0);
  return b >= 32 && b <= 126 ? ANCHOS[f][b - 32] : 556;
}

/** Width in points of text already in the font's encoding (WinAnsi for Helvetica). */
export function ancho(s: string, tam: number, f: Fuente = "F1"): number {
  let t = 0;
  for (const c of s) t += f === "F1" || f === "F2" ? anchoCar(c, f) : (ANCHOS_SIMBOLO[c] ?? 800);
  return (t * tam) / 1000;
}

const escapar = (s: string) => s.replace(/[\\()]/g, (c) => `\\${c}`);
const n = (v: number) => (Math.round(v * 100) / 100).toString();
const color = (c: Rgb) => c.map(n).join(" ");

/** The pages being drawn, and the file at the end. */
export class Lienzo {
  private paginas: string[][] = [[]];

  get numPaginas() {
    return this.paginas.length;
  }

  nuevaPagina() {
    this.paginas.push([]);
  }

  private get ops() {
    return this.paginas[this.paginas.length - 1];
  }

  /** Text on one line, `base` being its baseline. Helvetica text is converted to WinAnsi here. */
  texto(x: number, base: number, s: string, { tam, fuente = "F1", tinta }: { tam: number; fuente?: Fuente; tinta: Rgb }) {
    const t = fuente === "F1" || fuente === "F2" ? winAnsi(s) : s;
    this.ops.push(`BT /${fuente} ${n(tam)} Tf ${color(tinta)} rg ${n(x)} ${n(ALTO - base)} Td (${escapar(t)}) Tj ET`);
  }

  linea(x1: number, y1: number, x2: number, y2: number, tinta: Rgb, grosor: number) {
    this.ops.push(`${color(tinta)} RG ${n(grosor)} w ${n(x1)} ${n(ALTO - y1)} m ${n(x2)} ${n(ALTO - y2)} l S`);
  }

  /** A box, filled and/or outlined, with rounded corners when `radio` is given. */
  caja(x: number, y: number, w: number, h: number, { relleno, borde, grosor = 0.75, radio = 0 }: { relleno?: Rgb; borde?: Rgb; grosor?: number; radio?: number }) {
    if (!relleno && !borde) return;
    // An outline is drawn centred on the path: inset it by half its width so the box keeps its size.
    const m = borde ? grosor / 2 : 0;
    const [x0, x1, top, bottom] = [x + m, x + w - m, ALTO - (y + m), ALTO - (y + h - m)];
    const r = Math.min(radio, (x1 - x0) / 2, (top - bottom) / 2);
    const k = r * 0.5523;
    const camino = r
      ? [
          `${n(x0 + r)} ${n(top)} m`,
          `${n(x1 - r)} ${n(top)} l`,
          `${n(x1 - r + k)} ${n(top)} ${n(x1)} ${n(top - r + k)} ${n(x1)} ${n(top - r)} c`,
          `${n(x1)} ${n(bottom + r)} l`,
          `${n(x1)} ${n(bottom + r - k)} ${n(x1 - r + k)} ${n(bottom)} ${n(x1 - r)} ${n(bottom)} c`,
          `${n(x0 + r)} ${n(bottom)} l`,
          `${n(x0 + r - k)} ${n(bottom)} ${n(x0)} ${n(bottom + r - k)} ${n(x0)} ${n(bottom + r)} c`,
          `${n(x0)} ${n(top - r)} l`,
          `${n(x0)} ${n(top - r + k)} ${n(x0 + r - k)} ${n(top)} ${n(x0 + r)} ${n(top)} c h`,
        ].join(" ")
      : `${n(x0)} ${n(bottom)} ${n(x1 - x0)} ${n(top - bottom)} re`;
    const estilo = [relleno ? `${color(relleno)} rg` : "", borde ? `${color(borde)} RG ${n(grosor)} w` : ""].filter(Boolean).join(" ");
    this.ops.push(`${estilo} ${camino} ${relleno && borde ? "B" : relleno ? "f" : "S"}`);
  }

  /** The PDF file. */
  archivo({ titulo }: { titulo: string }): Uint8Array {
    const objetos: string[] = [];
    const obj = (cuerpo: string) => {
      objetos.push(cuerpo);
      return objetos.length;
    };
    const fuentes = {
      F1: obj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"),
      F2: obj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>"),
      F3: obj("<< /Type /Font /Subtype /Type1 /BaseFont /ZapfDingbats >>"),
      F4: obj("<< /Type /Font /Subtype /Type1 /BaseFont /Symbol >>"),
    };
    const recursos = `<< /Font << ${Object.entries(fuentes)
      .map(([k, v]) => `/${k} ${v} 0 R`)
      .join(" ")} >> >>`;
    const raizPaginas = obj(""); // filled in below, once the pages exist
    const ids = this.paginas.map((ops) => {
      const contenido = ops.join("\n");
      const flujo = obj(`<< /Length ${contenido.length} >>\nstream\n${contenido}\nendstream`);
      return obj(`<< /Type /Page /Parent ${raizPaginas} 0 R /MediaBox [0 0 ${ANCHO} ${ALTO}] /Resources ${recursos} /Contents ${flujo} 0 R >>`);
    });
    objetos[raizPaginas - 1] = `<< /Type /Pages /Kids [${ids.map((i) => `${i} 0 R`).join(" ")}] /Count ${ids.length} >>`;
    const info = obj(`<< /Title (${escapar(winAnsi(titulo))}) /Producer (Fast check) >>`);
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
}

// —— text that wraps, in runs of different styles ——

export interface Tramo {
  t: string;
  tam: number;
  fuente?: Fuente;
  tinta: Rgb;
  /** Drawn as a small label on this background (never split across lines). */
  fondo?: Rgb;
}
interface Pieza {
  x: number;
  t: string;
  tramo: Tramo;
  w: number;
}
export interface Linea {
  piezas: Pieza[];
  ancho: number;
  /** Largest type size on the line. */
  tam: number;
}

const RELLENO_ETIQUETA = 3;
const textoDe = (tr: Tramo) => (tr.fuente === "F3" || tr.fuente === "F4" ? tr.t : winAnsi(tr.t));

/** Lays runs of text into lines no wider than `max`. */
export function fluir(tramos: Tramo[], max: number): Linea[] {
  const lineas: Linea[] = [];
  let actual: Linea = { piezas: [], ancho: 0, tam: 0 };
  let espacio: Tramo | null = null;
  const cerrar = () => {
    lineas.push(actual);
    actual = { piezas: [], ancho: 0, tam: 0 };
    espacio = null;
  };
  const poner = (t: string, tr: Tramo, w: number) => {
    const ultima = actual.piezas[actual.piezas.length - 1];
    if (ultima && ultima.tramo === tr && !tr.fondo) {
      ultima.t += t;
      ultima.w += w;
    } else actual.piezas.push({ x: actual.ancho, t, tramo: tr, w });
    actual.ancho += w;
    actual.tam = Math.max(actual.tam, tr.tam);
  };
  for (const tr of tramos) {
    const f = tr.fuente ?? "F1";
    const trozos = tr.fondo ? [textoDe(tr)] : (textoDe(tr).match(/\S+|\s+/g) ?? []);
    for (const trozo of trozos) {
      if (!tr.fondo && /^\s+$/.test(trozo)) {
        if (actual.piezas.length) espacio = tr;
        continue;
      }
      const w = ancho(trozo, tr.tam, f) + (tr.fondo ? 2 * RELLENO_ETIQUETA : 0);
      const hueco: Tramo | null = espacio;
      const wHueco = hueco ? ancho(" ", hueco.tam, hueco.fuente ?? "F1") : 0;
      if (actual.piezas.length && actual.ancho + wHueco + w > max) cerrar();
      else if (hueco) poner(" ", hueco, wHueco);
      espacio = null;
      // A single word longer than the line: cut it.
      let resto = trozo;
      while (!tr.fondo && ancho(resto, tr.tam, f) > max - actual.ancho && resto.length > 1) {
        let i = resto.length - 1;
        while (i > 1 && ancho(resto.slice(0, i), tr.tam, f) > max - actual.ancho) i--;
        poner(resto.slice(0, i), tr, ancho(resto.slice(0, i), tr.tam, f));
        cerrar();
        resto = resto.slice(i);
      }
      poner(resto, tr, tr.fondo ? w : ancho(resto, tr.tam, f));
    }
  }
  if (actual.piezas.length) lineas.push(actual);
  return lineas;
}

/** Height of these lines at this line height (a multiple of each line's largest type size). */
export const altoLineas = (lineas: Linea[], interlineado: number) => lineas.reduce((s, l) => s + l.tam * interlineado, 0);

/**
 * Draws lines laid out by fluir from `top`, the glyphs centred in each line box as in CSS. `alinear: "derecha"`
 * puts each line's end at x + max. Returns the height used.
 */
export function dibujarLineas(lz: Lienzo, lineas: Linea[], x: number, top: number, interlineado: number, { max = 0, alinear = "izquierda" } = {}) {
  let y = top;
  for (const l of lineas) {
    const alto = l.tam * interlineado;
    // Helvetica: ascender 0.718 em, descender 0.207 em.
    const base = y + (alto - 0.925 * l.tam) / 2 + 0.718 * l.tam;
    const dx = alinear === "derecha" ? max - l.ancho : 0;
    for (const p of l.piezas) {
      const fuente = p.tramo.fuente ?? "F1";
      if (p.tramo.fondo) {
        lz.caja(x + dx + p.x, base - 0.78 * p.tramo.tam, p.w, p.tramo.tam * 1.05, { relleno: p.tramo.fondo, radio: 2 });
        lz.texto(x + dx + p.x + RELLENO_ETIQUETA, base, p.t, { tam: p.tramo.tam, fuente, tinta: p.tramo.tinta });
      } else lz.texto(x + dx + p.x, base, p.t, { tam: p.tramo.tam, fuente, tinta: p.tramo.tinta });
    }
    y += alto;
  }
  return y - top;
}

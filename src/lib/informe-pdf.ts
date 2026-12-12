// The candidate's verification report as a PDF file, made on the server: the same document the profile's
// "Export PDF" prints from the browser (app/candidate-profile/Informe.tsx), section by section and with the same
// colours, so the file from the API or the MCP server matches the one saved from the page. Helvetica stands in
// for the app's typeface. What goes in comes from lib/informe.ts, shared with the page.
import { type Check, counts, type Perfil, STATUS, type Status } from "@/app/candidate-profile/data";
import { agruparPorApartado, criticaSinFuentes, guiaInforme } from "./informe";
import { ALTO, altoLineas, ANCHO, dibujarLineas, fluir, hex, Lienzo, type Linea, mezcla, type Rgb, type Tramo } from "./pdf";

// Design tokens (DESIGN.md §14, app/globals.css).
const C = {
  ink: hex("#111316"),
  muted: hex("#5D6168"),
  rule: hex("#E4E2DC"),
  controlBorder: hex("#8A8D93"),
  surface: hex("#FFFFFF"),
  risk: hex("#B42318"),
  riskTint: hex("#FBEAE8"),
  review: hex("#B54708"),
  reviewTint: hex("#FDF1E4"),
  ok: hex("#1E7A46"),
  okTint: hex("#E8F3EC"),
  none: hex("#5D6168"),
  noneTint: hex("#F3F2EE"),
};
const COLOR: Record<Status, { tinta: Rgb; fondo: Rgb }> = {
  verified: { tinta: C.ok, fondo: C.okTint },
  partial: { tinta: C.review, fondo: C.reviewTint },
  unverified: { tinta: C.none, fondo: C.noneTint },
  false: { tinta: C.risk, fondo: C.riskTint },
};
const RIESGO: Record<NonNullable<Perfil["revision"]>["riesgo"], { label: string; tinta: Rgb; fondo: Rgb }> = {
  low: { label: "Low", tinta: C.ok, fondo: C.okTint },
  medium: { label: "Medium", tinta: C.review, fondo: C.reviewTint },
  high: { label: "High", tinta: C.risk, fondo: C.riskTint },
};
const estados: Status[] = ["verified", "partial", "unverified", "false"];

// The print page: A4 with 14 mm margins and 16 mm at the bottom (globals.css @page). CSS px are 0.75 pt.
const MM = 72 / 25.4;
const X = 14 * MM;
const ARRIBA = 14 * MM;
const LIMITE = ALTO - 16 * MM;
const W = ANCHO - 2 * X;
const SNUG = 1.375;

/** The status mark: ✓ and ✕ from ZapfDingbats, ≈ from Symbol, ? as text. */
function marca(s: Status, tam: number, tinta: Rgb): Tramo {
  if (s === "verified") return { t: "3", fuente: "F3", tam: tam * 0.85, tinta };
  if (s === "false") return { t: "5", fuente: "F3", tam: tam * 0.85, tinta };
  if (s === "partial") return { t: "\xbb", fuente: "F4", tam, tinta };
  return { t: "?", fuente: "F2", tam, tinta };
}
const estado = (s: Status, tam: number, fuente: "F1" | "F2", tinta = COLOR[s].tinta): Tramo[] => [
  marca(s, tam, tinta),
  { t: ` ${STATUS[s].label}`, tam, fuente, tinta },
];

/** The report for this profile; `guia` is the claims picked for the interview guide. */
export function informePdf(perfil: Perfil, guia: string[]): Uint8Array {
  const { candidate, job, checks, checkOrder, revision } = perfil;
  const lz = new Lienzo();
  let y = ARRIBA;

  /**
   * Places a block `alto` high, `antes` below what came before, on a new page if it doesn't fit (as
   * break-inside: avoid). `reservar` keeps it with what follows (break-after: avoid).
   */
  const poner = (alto: number, antes: number, dibujar: (top: number) => void, reservar = 0) => {
    if (y > ARRIBA && y + antes + alto + reservar > LIMITE) {
      lz.nuevaPagina();
      y = ARRIBA;
    } else y += antes;
    dibujar(y);
    y += alto;
  };
  const parrafo = (tramos: Tramo[], antes: number, { x = X, w = W, interlineado = SNUG, reservar = 0 } = {}) => {
    const l = fluir(tramos, w);
    poner(altoLineas(l, interlineado), antes, (top) => dibujarLineas(lz, l, x, top, interlineado), reservar);
  };
  const h2 = (t: string, antes: number) => parrafo([{ t, tam: 13, fuente: "F2", tinta: C.ink }], antes, { reservar: 60 });
  const plural = (n: number, s: string) => `${n} ${s}${n === 1 ? "" : "s"}`;

  // —— header ——
  {
    const sobre = fluir([{ t: "CV verification report", tam: 9, fuente: "F2", tinta: C.muted }], W);
    const nombre = fluir([{ t: candidate.name, tam: 20, fuente: "F2", tinta: C.ink }], W);
    const filas: [string, string][] = [
      ["Position", job.role],
      ["Company", job.company],
      ["Verified on", candidate.checkedOn],
    ];
    const dt = filas.map(([k]) => fluir([{ t: k, tam: 10, tinta: C.muted }], W));
    const colDt = Math.max(...dt.map((l) => l[0]?.ancho ?? 0));
    const dd = filas.map(([, v]) => fluir([{ t: v, tam: 10, tinta: C.ink }], W - colDt - 12));
    const altoFilas = dd.map((l, i) => Math.max(altoLineas(l, SNUG), altoLineas(dt[i], SNUG)));
    const alto = altoLineas(sobre, SNUG) + 3 + altoLineas(nombre, 1.25) + 6 + altoFilas.reduce((a, b) => a + b, 0) + 1.5 * (filas.length - 1) + 9 + 1.5;
    poner(alto, 0, (top) => {
      let t = top + dibujarLineas(lz, sobre, X, top, SNUG) + 3;
      t += dibujarLineas(lz, nombre, X, t, 1.25) + 6;
      filas.forEach((_, i) => {
        dibujarLineas(lz, dt[i], X, t, SNUG);
        dibujarLineas(lz, dd[i], X + colDt + 12, t, SNUG);
        t += altoFilas[i] + 1.5;
      });
      lz.linea(X, top + alto - 0.75, X + W, top + alto - 0.75, C.ink, 1.5);
    });
  }

  // —— summary ——
  const c = counts(perfil);
  const criticasSinFuentes = checkOrder.filter((id) => criticaSinFuentes(checks[id])).length;
  h2("Summary", 15);
  parrafo(
    [
      { t: `${plural(checkOrder.length, "claim")} checked`, tam: 10, tinta: C.muted },
      ...(criticasSinFuentes > 0
        ? [
            { t: " · ", tam: 10, tinta: C.muted },
            { t: `${plural(criticasSinFuentes, "critical claim")} with no sources`, tam: 10, fuente: "F2" as const, tinta: C.risk },
          ]
        : []),
    ],
    0,
    { reservar: 50 },
  );
  {
    const gap = 6;
    const wc = (W - 3 * gap) / 4;
    const etiquetas = estados.map((s) => fluir(estado(s, 9, "F1"), wc - 18));
    const alto = 6 + 18 + 3 + Math.max(...etiquetas.map((l) => altoLineas(l, SNUG))) + 6;
    poner(alto, 6, (top) =>
      estados.forEach((s, i) => {
        const x = X + i * (wc + gap);
        const { tinta, fondo } = COLOR[s];
        lz.caja(x, top, wc, alto, { relleno: fondo, borde: mezcla(tinta, fondo, 0.25), radio: 3 });
        dibujarLineas(lz, fluir([{ t: String(c[s]), tam: 18, fuente: "F2", tinta }], wc - 18), x + 9, top + 6, 1);
        dibujarLineas(lz, etiquetas[i], x + 9, top + 6 + 18 + 3, SNUG);
      }),
    );
  }
  if (revision) {
    const r = RIESGO[revision.riesgo];
    const iw = W - 18 - 1.5;
    const titulo = fluir([{ t: `Embellishment risk: ${r.label}`, tam: 10, fuente: "F2", tinta: r.tinta }], iw);
    const motivos = revision.motivos.map((m) => fluir([{ t: m, tam: 10, tinta: r.tinta }], iw - 15));
    const nota = fluir([{ t: `Up to ${revision.tope} critical claims are checked in depth.`, tam: 9, tinta: mezcla(r.tinta, r.fondo, 0.8) }], iw);
    const altoMotivos = motivos.reduce((s, l) => s + altoLineas(l, SNUG), 0);
    const alto = 6 + altoLineas(titulo, SNUG) + (motivos.length ? 3 + altoMotivos : 0) + 3 + altoLineas(nota, SNUG) + 6;
    poner(alto, 9, (top) => {
      lz.caja(X, top, W, alto, { relleno: r.fondo, borde: r.tinta, radio: 3 });
      const x = X + 9.75;
      let t = top + 6 + dibujarLineas(lz, titulo, x, top + 6, SNUG);
      if (motivos.length) t += 3;
      for (const l of motivos) {
        dibujarLineas(lz, fluir([{ t: "•", tam: 10, tinta: r.tinta }], 15), x + 5, t, SNUG);
        t += dibujarLineas(lz, l, x + 15, t, SNUG);
      }
      dibujarLineas(lz, nota, x, t + 3, SNUG);
    });
  }

  // —— claims ——
  const grupos = agruparPorApartado(perfil);
  h2("Claims", 18);
  if (!grupos.length) parrafo([{ t: "No claims were checked.", tam: 10, tinta: C.muted }], 0);
  for (const g of grupos) {
    const tarjetas = g.ids.map((id) => tarjeta(checks[id]));
    const l = fluir([{ t: g.label, tam: 11, fuente: "F2", tinta: C.ink }], W);
    const alto = altoLineas(l, SNUG) + 1.5 + 0.75;
    poner(
      alto,
      12,
      (top) => {
        dibujarLineas(lz, l, X, top, SNUG);
        lz.linea(X, top + alto - 0.375, X + W, top + alto - 0.375, C.controlBorder, 0.75);
      },
      // The heading stays with its first claim.
      6 + (tarjetas[0]?.alto ?? 0),
    );
    for (const t of tarjetas) poner(t.alto, 6, t.dibujar);
  }

  /** One claim's card, measured: placed by the caller so a heading can keep it close. */
  function tarjeta(ch: Check) {
    const tinta = COLOR[ch.status].tinta;
    const rojo = criticaSinFuentes(ch);
    const iw = W - 18 - 1.5;
    const estadoL = fluir(estado(ch.status, 9, "F2"), iw);
    const wEstado = estadoL[0]?.ancho ?? 0;
    const etiqueta = fluir([{ t: ch.label, tam: 10.5, fuente: "F2", tinta: C.ink }], iw - wEstado - 9);
    const altoCabeza = Math.max(altoLineas(etiqueta, SNUG), altoLineas(estadoL, SNUG));
    const critica = ch.critical
      ? fluir(
          [
            { t: "Critical ", tam: 8, fuente: "F2", tinta: rojo ? C.risk : C.ink },
            { t: ch.critical + (rojo ? " No source backs it: ask about it first." : ""), tam: 9, tinta: rojo ? C.risk : C.ink },
          ],
          iw,
        )
      : null;
    const cw = (iw - 9) / 2;
    const dice = [
      fluir([{ t: "CV says", tam: 8, fuente: "F2", tinta: C.muted }], cw),
      fluir([{ t: `“${ch.claimed}”`, tam: 9.5, tinta: C.ink }], cw),
    ];
    const hallado = [
      fluir(
        [
          { t: "We found", tam: 8, fuente: "F2", tinta: C.muted },
          ...(ch.confidence > 0 ? [{ t: ` · confidence ${ch.confidence}%`, tam: 8, tinta: C.muted }] : []),
        ],
        cw,
      ),
      fluir([{ t: ch.found ?? "No evidence either way.", tam: 9.5, tinta }], cw),
    ];
    const altoCol = (ls: Linea[][]) => ls.reduce((s, l) => s + altoLineas(l, SNUG), 0);
    const altoGrid = Math.max(altoCol(dice), altoCol(hallado));
    const evidencia = fluir([{ t: "Evidence", tam: 8, fuente: "F2", tinta: C.muted }], iw);
    const fuentes = ch.sources.length
      ? ch.sources.map((s) =>
          fluir(
            [
              { t: s.kind, tam: 8, tinta: C.muted, fondo: C.noneTint },
              { t: ` ${s.name}`, tam: 9, tinta: C.ink },
              ...(s.detail ? [{ t: `: ${s.detail}`, tam: 9, tinta: C.muted }] : []),
            ],
            iw,
          ),
        )
      : [fluir([{ t: "No sources.", tam: 9, fuente: rojo ? ("F2" as const) : ("F1" as const), tinta: rojo ? C.risk : C.muted }], iw)];
    const altoFuentes = fuentes.reduce((s, l) => s + altoLineas(l, SNUG), 0) + (ch.sources.length ? 1.5 + 1.5 * (fuentes.length - 1) : 0);
    const alto = 6 + altoCabeza + (critica ? 3 + altoLineas(critica, SNUG) : 0) + 4.5 + altoGrid + 4.5 + altoLineas(evidencia, SNUG) + altoFuentes + 6;

    const dibujar = (top: number) => {
      lz.caja(X, top, W, alto, { borde: rojo ? C.risk : C.rule, radio: 7.5 });
      const x = X + 9.75;
      let t = top + 6;
      dibujarLineas(lz, etiqueta, x, t, SNUG);
      dibujarLineas(lz, estadoL, x, t, SNUG, { max: iw, alinear: "derecha" });
      t += altoCabeza;
      if (critica) t += 3 + dibujarLineas(lz, critica, x, t + 3, SNUG);
      t += 4.5;
      let t1 = t;
      for (const l of dice) t1 += dibujarLineas(lz, l, x, t1, SNUG);
      let t2 = t;
      for (const l of hallado) t2 += dibujarLineas(lz, l, x + cw + 9, t2, SNUG);
      t += altoGrid + 4.5;
      t += dibujarLineas(lz, evidencia, x, t, SNUG);
      if (ch.sources.length) t += 1.5;
      fuentes.forEach((l, i) => {
        t += dibujarLineas(lz, l, x, t, SNUG) + (i < fuentes.length - 1 ? 1.5 : 0);
      });
    };
    return { alto, dibujar };
  }

  // —— interview guide ——
  const { enGuia, resto } = guiaInforme(perfil, guia);
  h2("Interview guide", 18);
  if (enGuia.length + resto.length === 0) parrafo([{ t: "Nothing left to ask: every claim is verified.", tam: 10, tinta: C.muted }], 0);
  const preguntas = (ids: string[], desde: number) =>
    ids.forEach((id, i) => {
      const ch = checks[id];
      const numero = fluir([{ t: `${desde + i + 1}.`, tam: 10, fuente: "F2", tinta: C.muted }], 15);
      const tw = W - 15 - 6;
      const pregunta = fluir([{ t: ch.question ?? "", tam: 10, tinta: C.ink }], tw);
      const meta = fluir(
        [
          ...estado(ch.status, 8.5, "F1"),
          { t: ` · ${ch.label} · ${perfil.itemLabel[perfil.checkItem[id]] ?? "Other"}`, tam: 8.5, tinta: C.muted },
          ...(ch.critical ? [{ t: " · Critical", tam: 8.5, fuente: "F2" as const, tinta: C.risk }] : []),
        ],
        tw,
      );
      const alto = altoLineas(pregunta, SNUG) + altoLineas(meta, SNUG);
      poner(alto, i === 0 ? 3 : 4.5, (top) => {
        dibujarLineas(lz, numero, X, top, SNUG, { max: 15, alinear: "derecha" });
        const t = top + dibujarLineas(lz, pregunta, X + 21, top, SNUG);
        dibujarLineas(lz, meta, X + 21, t, SNUG);
      });
    });
  if (enGuia.length) {
    parrafo([{ t: "Questions in the guide", tam: 10, fuente: "F2", tinta: C.muted }], 6, { reservar: 40 });
    preguntas(enGuia, 0);
  }
  if (resto.length) {
    parrafo([{ t: "Other open claims", tam: 10, fuente: "F2", tinta: C.muted }], 9, { reservar: 40 });
    preguntas(resto, enGuia.length);
  }

  // —— footer ——
  {
    const l = fluir([{ t: `${candidate.name} · ${job.role} at ${job.company} · CV verified on ${candidate.checkedOn}`, tam: 8, tinta: C.muted }], W);
    poner(0.75 + 6 + altoLineas(l, SNUG), 24, (top) => {
      lz.linea(X, top + 0.375, X + W, top + 0.375, C.controlBorder, 0.75);
      dibujarLineas(lz, l, X, top + 6.75, SNUG);
    });
  }

  return lz.archivo({ titulo: tituloInforme(perfil) });
}

/** The document's title, and the name the page suggests when saving it. */
export const tituloInforme = (perfil: Pick<Perfil, "candidate" | "job">) => `Verification report: ${perfil.candidate.name}, ${perfil.job.role}`;

import type { CvClaims } from "./types";

export type TipoAfirmacion = "empresa" | "puesto" | "fechas" | "logro" | "anos" | "formacion";

/** One atomic claim of the CV, verified on its own. */
export interface Afirmacion {
  id: string;
  tipo: TipoAfirmacion;
  etapa: number | null;
  label: string;
  claimed: string;
}

/** Splits an extracted CV into atomic claims: stages first, then achievements, years and education. */
export function trocear(claims: CvClaims): Afirmacion[] {
  const out: Afirmacion[] = [];
  claims.experiencias.forEach((e, i) => {
    const periodo = `${e.inicio} – ${e.fin ?? "actualidad"}`;
    out.push(
      { id: `e${i}-empresa`, tipo: "empresa", etapa: i, label: `Trabajó en ${e.empresa}`, claimed: e.empresa },
      { id: `e${i}-puesto`, tipo: "puesto", etapa: i, label: `${e.puesto} en ${e.empresa}`, claimed: e.puesto },
      { id: `e${i}-fechas`, tipo: "fechas", etapa: i, label: `${e.empresa}: ${periodo}`, claimed: periodo },
    );
  });
  claims.logros.forEach((texto, k) => {
    out.push({ id: `logro-${k}`, tipo: "logro", etapa: null, label: texto.slice(0, 80), claimed: texto });
  });
  const n = claims.anos_experiencia_declarados;
  if (n != null) {
    out.push({ id: "anos", tipo: "anos", etapa: null, label: `${n} años de experiencia`, claimed: `${n}` });
  }
  claims.formacion.forEach((texto, k) => {
    out.push({ id: `formacion-${k}`, tipo: "formacion", etapa: null, label: texto, claimed: texto });
  });
  return out;
}

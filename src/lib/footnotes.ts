// Numbers the dataset rows behind a check's findings, so each finding can cite them as [1], [2]…
import type { Hallazgo } from "./types";

export function numerarFuentes(hallazgos: Hallazgo[]): { fuentes: string[]; notas: (h: Hallazgo) => number[] } {
  const indice = new Map<string, number>();
  for (const h of hallazgos) for (const e of h.evidencia) if (!indice.has(e)) indice.set(e, indice.size + 1);
  return { fuentes: [...indice.keys()], notas: (h) => h.evidencia.map((e) => indice.get(e) ?? 0).filter(Boolean) };
}

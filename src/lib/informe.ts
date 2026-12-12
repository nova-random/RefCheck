// What goes into a candidate's printable verification report (app/candidate-profile/Informe.tsx), kept
// apart from the markup so it can be tested.
import { type Perfil, statusOrder } from "@/app/candidate-profile/data";

/** Checks grouped by CV item, items in the order their first check appears. */
export function agruparPorApartado({ checkOrder, checkItem, itemLabel }: Pick<Perfil, "checkOrder" | "checkItem" | "itemLabel">) {
  const grupos = new Map<string, string[]>();
  for (const id of checkOrder) {
    const item = checkItem[id] ?? "other";
    grupos.set(item, [...(grupos.get(item) ?? []), id]);
  }
  return [...grupos].map(([item, ids]) => ({ item, label: itemLabel[item] ?? "Other", ids }));
}

/** The interview guide as printed: the questions picked for it, then every other open claim with a question; worst first. */
export function guiaInforme({ checks, checkOrder }: Pick<Perfil, "checks" | "checkOrder">, elegidas: string[]) {
  const porRiesgo = (a: string, b: string) => statusOrder.indexOf(checks[a].status) - statusOrder.indexOf(checks[b].status);
  const conPregunta = checkOrder.filter((id) => checks[id].question).sort(porRiesgo);
  return {
    enGuia: conPregunta.filter((id) => elegidas.includes(id)),
    resto: conPregunta.filter((id) => !elegidas.includes(id) && checks[id].status !== "verified"),
  };
}

/** Critical claims nothing backs: the report marks them in red. */
export const criticaSinFuentes = (ch: Perfil["checks"][string]) => !!ch.critical && ch.sources.length === 0;

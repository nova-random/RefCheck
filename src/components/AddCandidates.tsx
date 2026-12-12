"use client";
// Add candidates to a position. Three layouts are being prototyped (?variant=a|b|c); once one is chosen
// it replaces this switch.
import { useParams } from "next/navigation";
import { Aviso, Cargando, Miga } from "@/components/ui";
import { usePosicion } from "@/lib/client";
import { useAdd } from "./add/useAdd";
import { VARIANTES } from "./add/variants";
import { useVariante, VariantSwitcher } from "./add/VariantSwitcher";

export function AnadirCandidatos() {
  const { id } = useParams<{ id: string }>();
  const { posicion, error, recargar } = usePosicion(id);
  const add = useAdd(id, recargar);
  const { actual, indice } = useVariante(VARIANTES);

  if (error)
    return (
      <main className="mx-auto w-full max-w-6xl px-6 pt-8">
        <Aviso>{error}</Aviso>
      </main>
    );
  if (!posicion) return <Cargando />;

  const { Componente } = actual;
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-6 pb-24 pt-5">
      <div className="flex flex-col gap-2.5">
        <Miga pasos={[{ href: "/", texto: "Posiciones" }, { href: `/positions/${id}`, texto: posicion.titulo }, { texto: "Añadir candidatos" }]} />
        <h1 className="text-3xl font-bold tracking-tight">Añadir candidatos</h1>
        <p className="text-[15px] text-zinc-500">Cada CV se comprueba solo en cuanto llega, en unos segundos.</p>
      </div>
      <Componente posicion={posicion} add={add} />
      <VariantSwitcher variantes={VARIANTES} indice={indice} />
    </main>
  );
}

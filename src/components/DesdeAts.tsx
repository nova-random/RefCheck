"use client";
// Placeholder until the ATS candidate connectors land.
import { tarjeta } from "@/components/ui";
import type { Posicion } from "@/lib/posiciones";

export function DesdeAts({ posicion }: { posicion: Posicion }) {
  return (
    <section className={`${tarjeta} flex flex-col gap-3 p-5`}>
      <h2 className="text-base font-bold">Desde tu ATS</h2>
      <p className="text-sm text-zinc-700">Los inscritos en {posicion.titulo} entrarán aquí y se comprobarán solos.</p>
    </section>
  );
}

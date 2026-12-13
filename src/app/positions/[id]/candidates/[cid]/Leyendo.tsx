"use client";
// A CV just uploaded, still being read: the profile shows the flow with its first step at work and asks the
// server every moment how it's going. Once read it shows the profile (same page, now with the claims); if the
// read found the same person already in the job, it goes to the job's list, where that one is.
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { EnCurso, FlujoLeyendo } from "@/components/fc/FlujoVerificacion";
import { Miga } from "@/components/ui";
import { api } from "@/lib/client";
import type { Posicion } from "@/lib/positions";

const CADA_MS = 1500;

export function Leyendo({ posId, cid, titulo, nombre }: { posId: string; cid: string; titulo: string; nombre: string }) {
  const router = useRouter();

  useEffect(() => {
    let vivo = true;
    let t: ReturnType<typeof setTimeout>;
    const mirar = async () => {
      try {
        const { posicion } = await api<{ posicion: Posicion }>(`/api/positions/${posId}`);
        if (!vivo) return;
        const c = posicion.candidatos.find((x) => x.id === cid);
        if (!c) return router.replace(`/positions/${posId}`);
        if (c.estado !== "comprobando") return router.refresh();
      } catch {
        // A hiccup: ask again on the next turn.
      }
      if (vivo) t = setTimeout(mirar, CADA_MS);
    };
    t = setTimeout(mirar, CADA_MS);
    return () => {
      vivo = false;
      clearTimeout(t);
    };
  }, [posId, cid, router]);

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 pb-14 pt-5 sm:px-6">
      <Miga pasos={[{ href: "/positions", texto: "My jobs" }, { href: `/positions/${posId}`, texto: titulo }, { texto: nombre }]} />
      <div className="flex flex-col gap-3">
        <h1 className="text-[48px] font-semibold leading-[1.07] tracking-[-0.025em] max-lg:text-[40px] max-sm:text-[30px]">
          <span className="text-muted">{nombre}</span>
        </h1>
        <EnCurso agente={null} fase="leyendo" />
      </div>
      <FlujoLeyendo />
    </main>
  );
}

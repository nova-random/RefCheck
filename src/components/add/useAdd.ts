"use client";
// What every "add candidates" layout shares: sending CVs (files, text, a network example, ATS applicants)
// and following each one until its check is done.
import { useCallback, useState } from "react";
import { api } from "@/lib/client";
import type { CandidatoPos } from "@/lib/positions";

export interface Envio {
  clave: string;
  nombre: string;
  origen: string;
  estado: "enviando" | "listo" | "error";
  candidato?: CandidatoPos;
  error?: string;
  /** Set when it was already in the position: not added again (lib/dedup.ts). */
  aviso?: string;
}

const YA_ESTA = "Already in this position: not added again.";
const EN_PARALELO = 3;
export const ACEPTA = ".pdf,.txt,.md,application/pdf,text/plain";
const valido = (f: File) => /\.(pdf|txt|md)$/i.test(f.name) || f.type === "application/pdf" || f.type.startsWith("text/");

export function useAdd(posId: string, alTerminar?: () => void) {
  const [envios, setEnvios] = useState<Envio[]>([]);

  const poner = useCallback(
    (clave: string, cambio: Partial<Envio>) => setEnvios((es) => es.map((e) => (e.clave === clave ? { ...e, ...cambio } : e))),
    [],
  );

  const enviar = useCallback(
    async (clave: string, body: FormData) => {
      try {
        const d = await api<{ candidato: CandidatoPos; duplicado?: boolean }>(`/api/positions/${posId}/candidates`, { method: "POST", body });
        const c = d.candidato;
        if (d.duplicado) poner(clave, { estado: "listo", candidato: c, nombre: c.nombre, aviso: YA_ESTA });
        else poner(clave, c.estado === "error" ? { estado: "error", error: c.error ?? undefined, candidato: c } : { estado: "listo", candidato: c, nombre: c.nombre });
      } catch (e) {
        poner(clave, { estado: "error", error: (e as Error).message });
      }
      alTerminar?.();
    },
    [posId, poner, alTerminar],
  );

  const subir = useCallback(
    async (ficheros: File[]) => {
      const nuevos = ficheros.filter(valido).map((f) => ({ f, clave: `f:${f.name}:${f.size}:${Math.random()}` }));
      const malos = ficheros.filter((f) => !valido(f));
      setEnvios((es) => [
        ...nuevos.map(({ f, clave }) => ({ clave, nombre: f.name, origen: "PDF", estado: "enviando" as const })),
        ...malos.map((f) => ({
          clave: `x:${f.name}:${Math.random()}`,
          nombre: f.name,
          origen: "File",
          estado: "error" as const,
          error: "PDF or text only. If it is a Word file, save it as PDF.",
        })),
        ...es,
      ]);
      // A few at a time: each CV is one Claude call.
      const cola = [...nuevos];
      await Promise.all(
        Array.from({ length: EN_PARALELO }, async () => {
          for (let x = cola.shift(); x; x = cola.shift()) {
            const body = new FormData();
            body.append("fichero", x.f);
            await enviar(x.clave, body);
          }
        }),
      );
    },
    [enviar],
  );

  const enviarTexto = useCallback(
    (texto: string) => {
      const clave = `t:${Date.now()}`;
      setEnvios((es) => [{ clave, nombre: "Pasted CV", origen: "Text", estado: "enviando" }, ...es]);
      const body = new FormData();
      body.append("texto", texto);
      return enviar(clave, body);
    },
    [enviar],
  );

  const enviarEjemplo = useCallback(
    (personaId: string, nombre: string, mentiras: boolean) => {
      const clave = `d:${personaId}:${Date.now()}`;
      setEnvios((es) => [{ clave, nombre, origen: "Network", estado: "enviando" }, ...es]);
      const body = new FormData();
      body.append("personaId", personaId);
      if (mentiras) body.append("mentiras", "1");
      return enviar(clave, body);
    },
    [enviar],
  );

  /** Applicants from an ATS: shown at once as in progress, then replaced by their checked candidate. */
  const traerAts = useCallback(
    async (plataforma: string, nombrePlataforma: string, inscritos: { externalId: string; nombre: string }[]) => {
      const clave = (ext: string) => `a:${plataforma}:${ext}`;
      setEnvios((es) => [
        ...inscritos.map((i) => ({ clave: clave(i.externalId), nombre: i.nombre, origen: nombrePlataforma, estado: "enviando" as const })),
        ...es,
      ]);
      try {
        const d = await api<{ candidatos: CandidatoPos[] }>(`/api/positions/${posId}/ats`, {
          method: "POST",
          json: { plataforma, ids: inscritos.map((i) => i.externalId) },
        });
        for (const c of d.candidatos)
          poner(clave(c.origen!.externalId), c.estado === "error" ? { estado: "error", error: c.error ?? undefined, candidato: c } : { estado: "listo", candidato: c });
        // The ones the server left out were already in the position.
        const traidos = new Set(d.candidatos.map((c) => c.origen!.externalId));
        for (const i of inscritos) if (!traidos.has(i.externalId)) poner(clave(i.externalId), { estado: "listo", aviso: YA_ESTA });
      } catch (e) {
        for (const i of inscritos) poner(clave(i.externalId), { estado: "error", error: (e as Error).message });
      }
      alTerminar?.();
    },
    [posId, poner, alTerminar],
  );

  return { envios, subir, enviarTexto, enviarEjemplo, traerAts };
}

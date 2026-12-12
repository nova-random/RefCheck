"use client";
// Browser side of the positions API: small fetch helpers and hooks that keep a position fresh.
import { useCallback, useEffect, useState } from "react";
import type { CandidatoPos, Posicion } from "./posiciones";

export async function api<T>(url: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...resto } = init ?? {};
  const r = await fetch(url, {
    ...resto,
    ...(json !== undefined ? { body: JSON.stringify(json), headers: { "content-type": "application/json" } } : {}),
  });
  const d = await r.json().catch(() => ({ error: `Error ${r.status}` }));
  // A candidate that could not be checked still comes back, with its error inside.
  if (!r.ok && !(d as { candidato?: unknown }).candidato) throw new Error((d as { error?: string }).error ?? `Error ${r.status}`);
  return d as T;
}

/** Polls while something is still being read on the server (requirements of an imported position). */
function ocupada(p: Posicion) {
  return p.requisitosEstado === "leyendo" || p.candidatos.some((c) => c.estado === "comprobando");
}

export function usePosiciones() {
  const [posiciones, setPosiciones] = useState<Posicion[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const recargar = useCallback(
    () =>
      api<{ posiciones: Posicion[] }>("/api/posiciones")
        .then((d) => {
          setPosiciones(d.posiciones);
          setError(null);
        })
        .catch((e: Error) => setError(e.message)),
    [],
  );
  useEffect(() => {
    recargar();
  }, [recargar]);
  useEffect(() => {
    if (!posiciones?.some(ocupada)) return;
    const t = setTimeout(recargar, 2500);
    return () => clearTimeout(t);
  }, [posiciones, recargar]);
  return { posiciones, error, recargar };
}

export function usePosicion(id: string) {
  const [posicion, setPosicion] = useState<Posicion | null>(null);
  const [error, setError] = useState<string | null>(null);
  const recargar = useCallback(
    () =>
      api<{ posicion: Posicion }>(`/api/posiciones/${id}`)
        .then((d) => {
          setPosicion(d.posicion);
          setError(null);
        })
        .catch((e: Error) => setError(e.message)),
    [id],
  );
  useEffect(() => {
    recargar();
  }, [recargar]);
  useEffect(() => {
    if (!posicion || !ocupada(posicion)) return;
    const t = setTimeout(recargar, 2500);
    return () => clearTimeout(t);
  }, [posicion, recargar]);
  /** Replaces one candidate locally, without waiting for a reload. */
  const ponerCandidato = useCallback((c: CandidatoPos) => {
    setPosicion((p) => {
      if (!p) return p;
      const i = p.candidatos.findIndex((x) => x.id === c.id);
      const candidatos = i >= 0 ? p.candidatos.map((x) => (x.id === c.id ? c : x)) : [c, ...p.candidatos];
      return { ...p, candidatos };
    });
  }, []);
  return { posicion, setPosicion, error, recargar, ponerCandidato };
}

/** Message the recruiter sends the candidate to ask for consent before contacting their references. */
export function mensajeAutorizacion(nombre: string, puesto: string) {
  const pila = nombre.split(" ")[0];
  return `Hola ${pila}:

Gracias por tu candidatura a ${puesto}. Antes de la siguiente fase, ¿nos autorizas a confirmar tu trayectoria con alguna de las personas que coincidieron contigo en tus empresas anteriores? Solo preguntaríamos por fechas y puesto, nada más.

Si te parece bien, responde «sí» a este mensaje. Y si prefieres que no contactemos a alguien en concreto, dínoslo.

Un saludo`;
}

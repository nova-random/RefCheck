"use client";
// Browser side of the positions API: small fetch helpers and hooks that keep a position fresh.
import { useCallback, useEffect, useState } from "react";
import { conGuardados, guardarCandidatos, olvidar, podar } from "./copy";
import type { CandidatoPos, Posicion } from "./positions";

export async function api<T>(url: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...resto } = init ?? {};
  const r = await fetch(url, {
    ...resto,
    ...(json !== undefined ? { body: JSON.stringify(json), headers: { "content-type": "application/json" } } : {}),
  });
  const d = await r.json().catch(() => ({ error: `Error ${r.status}` }));
  // A candidate that could not be checked still comes back, with its error inside.
  if (!r.ok && !(d as { candidato?: unknown }).candidato) throw new Error((d as { error?: string }).error ?? `Error ${r.status}`);
  // Remember every candidate the server hands back (see copy.ts).
  const posId = /^\/api\/positions\/([^/?]+)\//.exec(url)?.[1];
  const { candidato, candidatos } = d as { candidato?: CandidatoPos; candidatos?: CandidatoPos[] };
  if (posId) guardarCandidatos(posId, [...(candidato ? [candidato] : []), ...(Array.isArray(candidatos) ? candidatos : [])]);
  if (url.startsWith("/api/reset")) olvidar();
  return d as T;
}

// CVs sent from this browser whose answer hasn't come back yet, per position. Kept outside React so it
// survives moving from "Add candidates" to the position's list: the list keeps reloading until they're in.
const enVuelo = new Map<string, number>();
export function marcarEnVuelo(posId: string, cambio: 1 | -1) {
  enVuelo.set(posId, Math.max(0, (enVuelo.get(posId) ?? 0) + cambio));
}
const hayEnVuelo = (posId: string) => (enVuelo.get(posId) ?? 0) > 0;

/** Polls while something is still being read on the server (requirements of an imported position). */
function ocupada(p: Posicion) {
  return p.requisitosEstado === "leyendo" || p.candidatos.some((c) => c.estado === "comprobando");
}

// The last positions this browser saw, so moving between pages shows them at once while they refresh behind
// (instead of a "Loading…" on every page). Only in the browser: on the server it would be shared by everyone.
const enNavegador = typeof window !== "undefined";
let todasVistas: Posicion[] | null = null;
const vistas = new Map<string, Posicion>();
function recordar(ps: Posicion[]) {
  todasVistas = ps;
  for (const p of ps) vistas.set(p.id, p);
}

/**
 * A position's candidates as every page should show them. When the server's storage is shared (always,
 * except files on Vercel) its list is the truth, and copies of candidates it no longer has are forgotten;
 * otherwise the ones only this browser kept are added (copy.ts). The same rule everywhere, so the jobs,
 * the candidates and a position's page count the same people.
 */
function conCopia(p: Posicion, compartido: boolean | undefined): Posicion {
  if (compartido === false) return { ...p, candidatos: conGuardados(p.id, p.candidatos) };
  podar(p.id, p.candidatos);
  return p;
}

export function usePosiciones() {
  const [posiciones, setPosiciones] = useState<Posicion[] | null>(() => (enNavegador ? todasVistas : null));
  const [error, setError] = useState<string | null>(null);
  const recargar = useCallback(
    () =>
      api<{ posiciones: Posicion[]; compartido?: boolean }>("/api/positions")
        .then((d) => {
          const ps = d.posiciones.map((p) => conCopia(p, d.compartido));
          if (enNavegador) recordar(ps);
          setPosiciones(ps);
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
  const [posicion, setPosicion] = useState<Posicion | null>(() => {
    return (enNavegador && vistas.get(id)) || null;
  });
  const [error, setError] = useState<string | null>(null);
  const recargar = useCallback(
    () =>
      api<{ posicion: Posicion; compartido?: boolean }>(`/api/positions/${id}`)
        .then((d) => {
          const p = conCopia(d.posicion, d.compartido);
          if (enNavegador) vistas.set(id, p);
          setPosicion(p);
          setError(null);
        })
        .catch((e: Error) => setError(e.message)),
    [id],
  );
  useEffect(() => {
    recargar();
  }, [recargar]);
  useEffect(() => {
    if (!posicion || !(ocupada(posicion) || hayEnVuelo(id))) return;
    const t = setTimeout(recargar, 2500);
    return () => clearTimeout(t);
  }, [posicion, recargar, id]);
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
  return `Hi ${pila},

Thanks for applying for ${puesto}. Before the next stage, may we confirm your work history with someone who worked with you at a previous company? We would only ask about dates and role, nothing else.

If that's fine with you, just reply "yes" to this message. And if there's anyone you'd rather we didn't contact, let us know.

Best regards`;
}

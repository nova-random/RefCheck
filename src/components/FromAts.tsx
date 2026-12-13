"use client";
// Applicants waiting in the ATS or job boards. Without the customer's key a connector answers with a
// simulated response in that platform's own format, and says so.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { PlatformLogo } from "@/components/PlatformLogo";
import { Aviso, btn1, Chip, enlace, Spinner } from "@/components/ui";
import type { Bandeja } from "@/lib/ats";
import { api } from "@/lib/client";
import type { Posicion } from "@/lib/positions";

interface InfoConector {
  id: string;
  nombre: string;
  acceso: "clave" | "partner";
  conectado: boolean;
  /** The company works with this platform; the others are shown disabled. */
  usada: boolean;
  comoActivar: string;
}

function haceDias(iso: string | null) {
  if (!iso) return null;
  const d = Math.round((Date.parse("2026-12-12T12:00:00Z") - Date.parse(iso)) / 86_400_000);
  return d <= 0 ? "today" : d === 1 ? "yesterday" : `${d} days ago`;
}

export function FromAts({
  posicion,
  onTraer,
  columna = false,
}: {
  posicion: Posicion;
  /** Shown in a side column on wide screens (lg+): platforms in one row above the applicants, not a list beside them. */
  columna?: boolean;
  onTraer: (plataforma: string, nombre: string, inscritos: { externalId: string; nombre: string }[]) => Promise<void>;
}) {
  const [conectores, setConectores] = useState<InfoConector[]>([]);
  const [empresa, setEmpresa] = useState("The company");
  const [sel, setSel] = useState<string | null>(null);
  const [b, setB] = useState<Bandeja | null>(null);
  const [cargando, setCargando] = useState(true);
  const [trayendo, setTrayendo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [elegidos, setElegidos] = useState<Set<string>>(new Set());
  const ultimo = useRef<string | null>(null);

  function abrir(id: string) {
    setSel(id);
    setB(null);
    setError(null);
    ultimo.current = id;
    // A platform the company doesn't use only explains how to turn it on.
    if (!conectores.find((c) => c.id === id)?.usada) return setCargando(false);
    setCargando(true);
    pedir(id);
  }

  // Sets state only after the request, so it can also run from the first effect.
  // Only the last platform asked for may write: a slow answer for an earlier click is dropped.
  async function pedir(id: string) {
    ultimo.current = id;
    try {
      const d = await api<Bandeja>(`/api/positions/${posicion.id}/ats?plataforma=${id}`);
      if (ultimo.current !== id) return;
      setB(d);
      // Nobody is picked to begin with: the recruiter chooses, or takes them all with "Select all".
      setElegidos(new Set());
    } catch (e) {
      if (ultimo.current === id) setError((e as Error).message);
    } finally {
      if (ultimo.current === id) setCargando(false);
    }
  }

  // Opens the platform the position came from, else one with a key, else the first the company uses.
  useEffect(() => {
    api<{ empresa: string; conectores: InfoConector[] }>(`/api/positions/${posicion.id}/ats`)
      .then((d) => {
        setConectores(d.conectores);
        setEmpresa(d.empresa);
        const suyas: string[] = [posicion.fuente, ...(posicion.publicadaEn ?? []).map((p) => p.plataforma)];
        const usadas = d.conectores.filter((x) => x.usada);
        const c = usadas.find((x) => suyas.includes(x.id)) ?? usadas.find((x) => x.conectado) ?? usadas[0];
        if (!c) return setCargando(false);
        setSel(c.id);
        pedir(c.id);
      })
      .catch((e: Error) => {
        setError(e.message);
        setCargando(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [posicion.id]);

  async function traer() {
    if (!b) return;
    const lista = b.inscritos.filter((i) => elegidos.has(i.externalId));
    setTrayendo(true);
    setB({ ...b, inscritos: b.inscritos.filter((i) => !elegidos.has(i.externalId)) });
    setElegidos(new Set());
    await onTraer(b.plataforma.id, b.plataforma.nombre, lista);
    setTrayendo(false);
  }

  const alternar = (id: string) =>
    setElegidos((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  // Desktop: a list on the left, ATS and job boards apart. Phones, and a side column: one row that scrolls
  // sideways, with every platform the company uses before the ones it doesn't.
  const usadasPrimero = (l: InfoConector[]) => [...l].sort((a, b) => Number(b.usada) - Number(a.usada));
  const grupos = [
    { titulo: "ATS", lista: usadasPrimero(conectores.filter((c) => c.acceso === "clave")) },
    { titulo: "Job boards", lista: usadasPrimero(conectores.filter((c) => c.acceso === "partner")) },
  ];
  const boton = (c: InfoConector) => (
    <button
      key={c.id}
      onClick={() => abrir(c.id)}
      aria-disabled={!c.usada || undefined}
      aria-current={sel === c.id ? "true" : undefined}
      className={`flex min-h-11 shrink-0 items-center gap-2.5 whitespace-nowrap rounded-panel px-3 text-left text-sm ${
        sel === c.id
          ? `bg-surface font-semibold  ring-1 ring-rule ${c.usada ? "" : "text-muted"}`
          : c.usada
            ? "font-medium text-ink hover:bg-surface"
            : "text-muted hover:bg-surface"
      }`}
    >
      <PlatformLogo id={c.id} nombre={c.nombre} apagado={!c.usada} />
      <span className="flex-1">
        {c.nombre}
        {!c.usada && <span className="sr-only"> (not used by your company)</span>}
      </span>
      {c.conectado && <span aria-label="connected" className="h-[9px] w-[9px] rounded-full bg-ok" />}
    </button>
  );
  // Compact layout: chips that wrap onto new lines, never a sideways scroll. The platforms the company
  // doesn't use stay folded behind "+N more" until asked for (or one of them is the open one).
  const todas = usadasPrimero(grupos.flatMap((g) => g.lista));
  const sinUsar = todas.filter((c) => !c.usada);
  const verSinUsar = sinUsar.some((c) => c.id === sel);
  const actual = todas.find((c) => c.id === sel);
  const selector = (
    <nav aria-label="Platforms">
      {/* Compact layout: one dropdown, the platforms the company uses first. */}
      <label className={`flex items-center gap-2.5 md:hidden ${columna ? "lg:flex" : ""}`}>
        {actual && <PlatformLogo id={actual.id} nombre={actual.nombre} apagado={!actual.usada} />}
        <span className="sr-only">Platform</span>
        <select value={sel ?? ""} onChange={(e) => abrir(e.target.value)} className="min-h-10 max-w-full rounded-full border border-rule bg-surface pl-3.5 text-sm font-semibold text-ink">
          <optgroup label="Your platforms">
            {todas.filter((c) => c.usada).map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
          </optgroup>
          {sinUsar.length > 0 && (
            <optgroup label="Not used by your company">
              {sinUsar.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
            </optgroup>
          )}
        </select>
      </label>
      <div className={`hidden flex-col gap-3 md:flex ${columna ? "lg:hidden" : ""}`}>
        {grupos.map((g) => (
          <div key={g.titulo} className="flex flex-col gap-0.5">
            <span className="px-3 pb-1 text-[13px] font-semibold text-muted">{g.titulo}</span>
            {g.lista.map(boton)}
          </div>
        ))}
      </div>
    </nav>
  );
  const elegida = conectores.find((c) => c.id === sel);

  const contenido = (
    <div className="flex min-w-0 flex-1 flex-col gap-2.5">
      {elegida && !elegida.usada && (
        <div className="flex flex-col items-start gap-2 rounded-control bg-paper px-4 py-5">
          <p className="text-sm font-semibold">
            {empresa} doesn’t use {elegida.nombre}.
          </p>
          <p className="text-sm text-muted">{elegida.comoActivar}</p>
          {/importar|\bimport/i.test(elegida.comoActivar) && (
            <Link href="/import" className={enlace}>
              Import postings
            </Link>
          )}
        </div>
      )}
      {cargando && (
        <p className="inline-flex items-center gap-2 py-2 text-sm text-muted">
          <Spinner /> Fetching applicants…
        </p>
      )}
      {error && <Aviso>{error}</Aviso>}
      {b && (
        <>
          {b.modo !== "simulado" && <p className="text-[13px] text-ok">Connected to {b.plataforma.nombre} with your key.</p>}
          {b.inscritos.length === 0 ? (
            <p className="py-3 text-sm text-muted">No new applicants on {b.plataforma.nombre}.</p>
          ) : (
            <>
              <div className="flex items-center justify-between gap-3 text-[13px] text-muted">
                <span aria-live="polite">
                  {elegidos.size} of {b.inscritos.length} selected
                </span>
                <button
                  type="button"
                  onClick={() => setElegidos(elegidos.size === b.inscritos.length ? new Set() : new Set(b.inscritos.map((i) => i.externalId)))}
                  className="min-h-9 font-semibold text-accent hover:underline"
                >
                  {elegidos.size === b.inscritos.length ? "Clear selection" : "Select all"}
                </button>
              </div>
              <ul>
                {b.inscritos.map((i) => (
                  <li key={i.externalId}>
                    <label className="flex min-h-11 cursor-pointer items-center gap-3 border-t border-rule py-2">
                      <input
                        type="checkbox"
                        checked={elegidos.has(i.externalId)}
                        onChange={() => alternar(i.externalId)}
                        className="h-[18px] w-[18px] shrink-0"
                      />
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="text-sm font-semibold">{i.nombre}</span>
                        <span className="truncate text-[13px] text-muted">
                          {[i.titular, i.fase, haceDias(i.aplicado)].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                      {!i.cv && <Chip tono="ninguno">No CV via API</Chip>}
                    </label>
                  </li>
                ))}
              </ul>
              <button onClick={traer} disabled={!elegidos.size || trayendo} className={`${btn1} self-start`}>
                {trayendo && <Spinner />} {elegidos.size ? `Bring in ${elegidos.size} and check` : "Select applicants to bring in"}
              </button>
            </>
          )}
          <details className="text-[13px]">
            <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-accent">See the API call</summary>
            <p className="mb-1.5 break-all font-code text-xs text-ink">
              {b.peticion.metodo} {b.peticion.url}
              <br />
              <span className="text-muted">Auth: {b.peticion.auth}</span>
            </p>
            <pre className="max-h-72 overflow-auto rounded-panel bg-paper p-3 font-code text-[11px] leading-relaxed text-ink">
              {JSON.stringify(b.bruto, null, 2)}
            </pre>
          </details>
        </>
      )}
    </div>
  );

  return (
    <div className={`flex flex-col gap-4 md:flex-row ${columna ? "lg:flex-col" : ""}`}>
      <div className={`flex shrink-0 flex-col gap-1.5 md:w-52 ${columna ? "lg:w-auto" : ""}`}>
        <div className={`md:rounded-panel md:bg-none-tint md:p-2 ${columna ? "lg:rounded-none lg:bg-transparent lg:p-0" : ""}`}>{selector}</div>
        {sinUsar.length > 0 && <p className={`px-1 text-xs text-muted ${verSinUsar ? "" : `hidden md:block ${columna ? "lg:hidden" : ""}`}`}>Greyed out: the ones {empresa} doesn’t use yet.</p>}
      </div>
      {contenido}
    </div>
  );
}

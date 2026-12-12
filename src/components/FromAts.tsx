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
}: {
  posicion: Posicion;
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
      setElegidos(new Set(d.inscritos.map((i) => i.externalId)));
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

  // Desktop: a list on the left, ATS and job boards apart. Phones: one row that scrolls sideways, with every
  // platform the company uses before the ones it doesn't.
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
      className={`flex min-h-11 shrink-0 items-center gap-2.5 whitespace-nowrap rounded-lg px-3 text-left text-sm ${
        sel === c.id
          ? `bg-white font-semibold shadow-sm ring-1 ring-stone-200 ${c.usada ? "" : "text-zinc-500"}`
          : c.usada
            ? "font-medium text-zinc-700 hover:bg-white/70"
            : "text-zinc-400 hover:bg-white/50"
      }`}
    >
      <PlatformLogo id={c.id} nombre={c.nombre} apagado={!c.usada} />
      <span className="flex-1">
        {c.nombre}
        {!c.usada && <span className="sr-only"> (not used by your company)</span>}
      </span>
      {c.conectado && <span aria-label="connected" className="h-1.5 w-1.5 rounded-full bg-emerald-600" />}
    </button>
  );
  const selector = (
    <nav aria-label="Platforms">
      <div className="-mx-1 flex gap-1 overflow-x-auto px-1 md:hidden">{usadasPrimero(grupos.flatMap((g) => g.lista)).map(boton)}</div>
      <div className="hidden flex-col gap-3 md:flex">
        {grupos.map((g) => (
          <div key={g.titulo} className="flex flex-col gap-0.5">
            <span className="px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-zinc-500">{g.titulo}</span>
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
        <div className="flex flex-col items-start gap-2 rounded-[10px] bg-stone-50 px-4 py-5">
          <p className="text-sm font-semibold">
            {empresa} doesn’t use {elegida.nombre}.
          </p>
          <p className="text-sm text-zinc-600">{elegida.comoActivar}</p>
          {/importar|\bimport/i.test(elegida.comoActivar) && (
            <Link href="/import" className={enlace}>
              Import postings
            </Link>
          )}
        </div>
      )}
      {cargando && (
        <p className="inline-flex items-center gap-2 py-2 text-sm text-zinc-600">
          <Spinner /> Fetching applicants…
        </p>
      )}
      {error && <Aviso>{error}</Aviso>}
      {b && (
        <>
          {b.modo === "simulado" ? (
            <p className="rounded-[10px] bg-amber-50 px-3 py-2.5 text-[13px] text-amber-900">
              <strong>Simulated.</strong> Without a {b.plataforma.nombre} {b.plataforma.acceso === "partner" ? "partner agreement" : "key"}, we answer
              in its API format with people from the network. {b.plataforma.comoConectar}
            </p>
          ) : (
            <p className="text-[13px] text-emerald-800">Connected to {b.plataforma.nombre} with your key.</p>
          )}
          {b.inscritos.length === 0 ? (
            <p className="py-3 text-sm text-zinc-500">No new applicants on {b.plataforma.nombre}.</p>
          ) : (
            <>
              <ul>
                {b.inscritos.map((i) => (
                  <li key={i.externalId}>
                    <label className="flex min-h-11 cursor-pointer items-center gap-3 border-t border-stone-100 py-2">
                      <input
                        type="checkbox"
                        checked={elegidos.has(i.externalId)}
                        onChange={() => alternar(i.externalId)}
                        className="h-[18px] w-[18px] shrink-0 accent-zinc-900"
                      />
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="text-sm font-semibold">{i.nombre}</span>
                        <span className="truncate text-[13px] text-zinc-500">
                          {[i.titular, i.fase, haceDias(i.aplicado)].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                      {!i.cv && <Chip tono="gris">No CV via API</Chip>}
                    </label>
                  </li>
                ))}
              </ul>
              <button onClick={traer} disabled={!elegidos.size || trayendo} className={`${btn1} self-start`}>
                {trayendo && <Spinner />} Bring in {elegidos.size} and check
              </button>
            </>
          )}
          <details className="text-[13px]">
            <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-blue-800">See the API call</summary>
            <p className="mb-1.5 break-all font-mono text-xs text-zinc-700">
              {b.peticion.metodo} {b.peticion.url}
              <br />
              <span className="text-zinc-500">Auth: {b.peticion.auth}</span>
            </p>
            <pre className="max-h-72 overflow-auto rounded-lg bg-stone-50 p-3 font-mono text-[11px] leading-relaxed text-zinc-700">
              {JSON.stringify(b.bruto, null, 2)}
            </pre>
          </details>
        </>
      )}
    </div>
  );

  return (
    <div className="flex flex-col gap-4 md:flex-row">
      <div className="flex shrink-0 flex-col gap-1.5 md:w-52">
        <div className="rounded-xl bg-stone-100 p-1.5 md:p-2">{selector}</div>
        {conectores.some((c) => !c.usada) && <p className="px-1 text-xs text-zinc-500">Greyed out: the ones {empresa} doesn’t use yet.</p>}
      </div>
      {contenido}
    </div>
  );
}

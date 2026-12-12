"use client";
// Candidates: everyone who applied to any job, in one list, with filters kept in the address so a link
// from Home lands already filtered.
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo } from "react";
import { Aviso, Cargando, ChipPrioridad, ChipVeredicto, campo, MarcaSimulado, tarjeta } from "@/components/ui";
import { usePosiciones } from "@/lib/client";
import { cuando, filasCandidatos, type FilaCandidato } from "@/lib/dashboard";
import { candidatoSimulado } from "@/lib/positions";

const ESTADOS: { id: string; texto: string; cumple: (f: FilaCandidato) => boolean }[] = [
  { id: "", texto: "Any status", cumple: () => true },
  { id: "first", texto: "Validate first", cumple: (f) => f.prioridad.nivel === "alta" },
  { id: "validate", texto: "To validate", cumple: (f) => f.prioridad.nivel === "media" },
  { id: "ready", texto: "Ready", cumple: (f) => f.prioridad.nivel === "baja" },
  { id: "unchecked", texto: "Not checked", cumple: (f) => f.prioridad.nivel === "sin_comprobar" },
  { id: "high-risk", texto: "High risk", cumple: (f) => f.c.resultado?.veredicto === "Alto riesgo" },
  { id: "pending-lines", texto: "With CV lines pending", cumple: (f) => f.lineasPendientes + f.lineasContradichas > 0 },
  { id: "consent", texto: "Waiting for consent", cumple: (f) => f.c.autorizacion === "pedida" },
];

const ORDEN_NIVEL = { alta: 0, media: 1, sin_comprobar: 2, baja: 3 } as const;

export default function Page() {
  return (
    <Suspense fallback={<Cargando />}>
      <Candidatos />
    </Suspense>
  );
}

function Candidatos() {
  const { posiciones, error } = usePosiciones();
  const parametros = useSearchParams();
  const router = useRouter();
  const ruta = usePathname();
  const q = parametros.get("q") ?? "";
  const trabajo = parametros.get("job") ?? "";
  const estado = parametros.get("status") ?? "";

  function poner(clave: string, valor: string) {
    const p = new URLSearchParams(parametros.toString());
    if (valor) p.set(clave, valor);
    else p.delete(clave);
    router.replace(p.size ? `${ruta}?${p}` : ruta, { scroll: false });
  }

  const todas = useMemo(() => (posiciones ? filasCandidatos(posiciones) : []), [posiciones]);
  const filas = useMemo(() => {
    const filtro = ESTADOS.find((e) => e.id === estado) ?? ESTADOS[0];
    const texto = q.trim().toLowerCase();
    return todas
      .filter((f) => !trabajo || f.p.id === trabajo)
      .filter(filtro.cumple)
      .filter((f) => !texto || `${f.c.nombre} ${f.c.titular ?? ""} ${f.c.ciudad ?? ""} ${f.p.titulo}`.toLowerCase().includes(texto))
      .sort((a, b) => ORDEN_NIVEL[a.prioridad.nivel] - ORDEN_NIVEL[b.prioridad.nivel] || b.prioridad.puntos - a.prioridad.puntos);
  }, [todas, q, trabajo, estado]);
  const filtrando = Boolean(q || trabajo || estado);

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-6 pb-14 pt-8">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-3xl font-bold tracking-tight">Candidates</h1>
        <p className="text-[15px] text-zinc-500">
          {posiciones ? `${todas.length} ${todas.length === 1 ? "candidate" : "candidates"} across ${posiciones.length} ${posiciones.length === 1 ? "job" : "jobs"}` : "Everyone who applied to your jobs"}
        </p>
      </div>

      <form role="search" onSubmit={(e) => e.preventDefault()} className="grid grid-cols-1 gap-2.5 sm:grid-cols-[1fr_auto_auto]">
        <label className="flex flex-col gap-1">
          <span className="sr-only">Search candidates</span>
          <input type="search" value={q} onChange={(e) => poner("q", e.target.value)} placeholder="Search by name, role or city" className={campo} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="sr-only">Job</span>
          <select value={trabajo} onChange={(e) => poner("job", e.target.value)} className={`${campo} sm:w-56`}>
            <option value="">All jobs</option>
            {(posiciones ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.titulo}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="sr-only">Status</span>
          <select value={estado} onChange={(e) => poner("status", e.target.value)} className={`${campo} sm:w-56`}>
            {ESTADOS.map((e) => (
              <option key={e.id} value={e.id}>
                {e.texto}
              </option>
            ))}
          </select>
        </label>
      </form>

      {error && <Aviso>{error}</Aviso>}
      {!posiciones && !error && <Cargando />}

      {posiciones && (
        <>
          <p aria-live="polite" className="-mt-2 flex flex-wrap items-center gap-3 text-[13px] text-zinc-500">
            {filtrando ? `${filas.length} of ${todas.length} shown` : `${filas.length} shown, validate-first on top`}
            {filtrando && (
              <button type="button" onClick={() => router.replace(ruta, { scroll: false })} className="font-semibold text-blue-800 hover:text-blue-950">
                Clear filters
              </button>
            )}
          </p>

          {!filas.length ? (
            <div className={`${tarjeta} flex flex-col items-center gap-2 p-10 text-center`}>
              <p className="text-lg font-semibold">{todas.length ? "No candidates match" : "No candidates yet"}</p>
              <p className="max-w-md text-sm text-zinc-500">
                {todas.length ? "Try another job or status, or clear the filters." : "Add candidates from one of your jobs and they show up here."}
              </p>
              {!todas.length && (
                <Link href="/positions" className="mt-1 text-sm font-semibold text-blue-800 hover:text-blue-950">
                  Go to your jobs
                </Link>
              )}
            </div>
          ) : (
            <>
              <div className="hidden overflow-hidden rounded-xl border border-stone-200 bg-white md:block">
                <table className="w-full border-separate border-spacing-0 text-left">
                  <thead>
                    <tr className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                      <th scope="col" className="border-b border-stone-100 px-4 py-3.5">Candidate</th>
                      <th scope="col" className="border-b border-stone-100 px-4 py-3.5">Job</th>
                      <th scope="col" className="border-b border-stone-100 px-4 py-3.5">Check</th>
                      <th scope="col" className="border-b border-stone-100 px-4 py-3.5">Next step</th>
                      <th scope="col" className="border-b border-stone-100 px-4 py-3.5 text-right">Lines pending</th>
                      <th scope="col" className="border-b border-stone-100 px-4 py-3.5">Applied</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filas.map((f) => (
                      <tr key={`${f.p.id}-${f.c.id}`} className="group align-top hover:bg-stone-50">
                        <th scope="row" className="border-b border-stone-100 px-4 py-3 font-normal group-last:border-0">
                          <Link href={`/positions/${f.p.id}/candidates/${f.c.id}`} className="flex flex-col gap-0.5 hover:text-blue-800">
                            <span className="flex flex-wrap items-center gap-2 text-[15px] font-semibold">
                              {f.c.nombre}
                              {f.simulado && <MarcaSimulado motivo={candidatoSimulado(f.c)!} />}
                            </span>
                            {f.c.titular && <span className="line-clamp-1 text-[13px] text-zinc-500">{[f.c.titular, f.c.ciudad].filter(Boolean).join(" · ")}</span>}
                          </Link>
                        </th>
                        <td className="border-b border-stone-100 px-4 py-3 text-sm group-last:border-0">
                          <Link href={`/positions/${f.p.id}`} className="hover:text-blue-800">
                            {f.p.titulo}
                          </Link>
                        </td>
                        <td className="border-b border-stone-100 px-4 py-3 group-last:border-0">
                          <ChipVeredicto veredicto={f.c.resultado?.veredicto ?? null} />
                        </td>
                        <td className="border-b border-stone-100 px-4 py-3 group-last:border-0">
                          <div className="flex flex-col items-start gap-1">
                            <ChipPrioridad nivel={f.prioridad.nivel} />
                            <span className="line-clamp-2 text-[13px] text-zinc-500">{f.prioridad.siguiente}</span>
                          </div>
                        </td>
                        <td className="border-b border-stone-100 px-4 py-3 text-right text-sm tabular-nums group-last:border-0">
                          {f.c.resultado ? (
                            <>
                              {f.lineasPendientes}
                              {f.lineasContradichas ? <span className="block text-[13px] font-semibold text-red-700">{f.lineasContradichas} contradicted</span> : null}
                            </>
                          ) : (
                            <span className="text-zinc-400">–</span>
                          )}
                        </td>
                        <td className="whitespace-nowrap border-b border-stone-100 px-4 py-3 text-[13px] text-zinc-500 group-last:border-0">
                          {f.c.creado ? cuando(f.c.creado) : "–"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <ul className="flex flex-col gap-2.5 md:hidden">
                {filas.map((f) => (
                  <li key={`${f.p.id}-${f.c.id}`}>
                    <Link href={`/positions/${f.p.id}/candidates/${f.c.id}`} className={`${tarjeta} flex flex-col gap-2 p-4`}>
                      <span className="flex items-start justify-between gap-3">
                        <span className="flex flex-col">
                          <span className="flex flex-wrap items-center gap-2 text-base font-semibold">
                            {f.c.nombre}
                            {f.simulado && <MarcaSimulado motivo={candidatoSimulado(f.c)!} />}
                          </span>
                          <span className="text-[13px] text-zinc-500">{f.p.titulo}</span>
                        </span>
                        <ChipVeredicto veredicto={f.c.resultado?.veredicto ?? null} />
                      </span>
                      <span className="flex flex-wrap items-center gap-2">
                        <ChipPrioridad nivel={f.prioridad.nivel} />
                        {f.c.resultado && (
                          <span className="text-[13px] text-zinc-500">
                            {f.lineasPendientes} {f.lineasPendientes === 1 ? "line" : "lines"} pending
                          </span>
                        )}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </main>
  );
}

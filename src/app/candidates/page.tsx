"use client";
// Candidates: everyone who applied to any job, in one list, with filters kept in the address so a link
// from Home lands already filtered.
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo } from "react";
import { DecisionBadge } from "@/components/DecisionControl";
import { Aviso, btn1, btn2, Cargando, ChipVeredicto, campo, filaTabla, FiltroChip, pagina, Pestanas, tabla, tarjeta, td, th, tTitulo } from "@/components/ui";
import { EnCursoFila, faseDe } from "@/components/fc/FlujoVerificacion";
import { usePosiciones } from "@/lib/client";
import { cuando, filasCandidatos, type FilaCandidato } from "@/lib/dashboard";
import { useDecisions } from "@/lib/decisions";

const ESTADOS: { id: string; texto: string; cumple: (f: FilaCandidato) => boolean }[] = [
  { id: "", texto: "All", cumple: () => true },
  // The states every page uses (DESIGN.md §4), from the verdict the chip shows.
  { id: "review", texto: "Needs review", cumple: (f) => f.c.resultado?.veredicto === "Revisar" },
  { id: "first", texto: "Validate first", cumple: (f) => f.prioridad.nivel === "alta" },
  { id: "validate", texto: "To validate", cumple: (f) => f.prioridad.nivel === "media" },
  { id: "ready", texto: "Clear", cumple: (f) => f.c.resultado?.veredicto === "Consistente" },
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
  const { getDecision } = useDecisions();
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

  const enTrabajo = todas.filter((f) => !trabajo || f.p.id === trabajo);
  const PESTANAS = ["", "review", "high-risk", "ready", "unchecked"];
  const pestanas = ESTADOS.filter((e) => PESTANAS.includes(e.id) || e.id === estado).map((e) => ({ id: e.id, texto: e.texto, n: enTrabajo.filter(e.cumple).length }));

  return (
    <main className={`${pagina} gap-5`}>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className={tTitulo}>Candidates</h1>
        <Link href="/positions" className={btn2}>
          Add candidates
        </Link>
      </header>

      <Pestanas etiqueta="Filter by status" opciones={pestanas} valor={estado} onCambio={(id) => poner("status", id)} />

      <form role="search" onSubmit={(e) => e.preventDefault()} className="flex flex-wrap items-center gap-2">
        <label className="w-full sm:w-64">
          <span className="sr-only">Search candidates</span>
          <input type="search" value={q} onChange={(e) => poner("q", e.target.value)} placeholder="Filter by name, role or city" className={`${campo} min-h-7! rounded-full! px-3! text-[13px]!`} />
        </label>
        <FiltroChip etiqueta="Job" valor={trabajo} onCambio={(id) => poner("job", id)} opciones={(posiciones ?? []).map((p) => ({ id: p.id, texto: p.titulo }))} />
        {filtrando && (
          <button type="button" onClick={() => router.replace(ruta, { scroll: false })} className="px-1 text-[13px] font-semibold text-accent hover:text-accent-hover">
            Clear filters
          </button>
        )}
      </form>

      {error && <Aviso>{error}</Aviso>}
      {!posiciones && !error && <Cargando />}

      {posiciones &&
        (!filas.length ? (
          <div className="flex flex-col items-center gap-1.5 py-16 text-center">
            <p className="text-[15px] font-semibold">{todas.length ? "No candidates match these filters" : "No candidates yet"}</p>
            <p className="max-w-md text-[14px] text-muted">
              {todas.length ? "Try another status or job, or clear the filters." : "Add candidates from one of your jobs and they show up here."}
            </p>
            {!todas.length && (
              <Link href="/positions" className={`${btn1} mt-2`}>
                Go to your jobs
              </Link>
            )}
          </div>
        ) : (
          <>
            <div className={`${tarjeta} overflow-x-auto px-6 py-1`}>
              <table className={`${tabla} min-w-[760px]`}>
                <thead>
                  <tr>
                    <th scope="col" className={th}>Candidate</th>
                    <th scope="col" className={th}>Current role</th>
                    <th scope="col" className={th}>Applied for</th>
                    <th scope="col" className={th}>Next step</th>
                    <th scope="col" className={th}>Applied</th>
                    <th scope="col" className={th}>
                      <span className="sr-only">Open</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filas.map((f) => (
                    <tr key={`${f.p.id}-${f.c.id}`} className={filaTabla}>
                      <th scope="row" className={`${td} whitespace-nowrap font-normal`}>
                        <span className="flex items-center gap-2">
                          {/* The whole row opens the candidate; the link's ::after covers it. */}
                          <Link href={`/positions/${f.p.id}/candidates/${f.c.id}`} className="font-semibold text-ink after:absolute after:inset-0">
                            {f.c.nombre}
                          </Link>
                          <ChipVeredicto veredicto={f.c.resultado?.veredicto ?? null} />
                          <DecisionBadge decision={getDecision(f.p.id, f.c.id)} />
                        </span>
                      </th>
                      <td className={`${td} max-w-[14rem] truncate text-muted`}>{[f.c.titular, f.c.ciudad].filter(Boolean).join(" · ") || "–"}</td>
                      <td className={`${td} whitespace-nowrap`}>{f.p.titulo}</td>
                      <td className={`${td} max-w-[18rem] text-muted`}>
                        {/* A check still running says so, as in a position's list. */}
                        {f.c.estado === "listo" && faseDe(f.c) ? (
                          <EnCursoFila fase={faseDe(f.c)!} />
                        ) : (
                          <span className="line-clamp-1" title={f.prioridad.siguiente}>
                            {f.prioridad.siguiente}
                          </span>
                        )}
                      </td>
                      <td className={`${td} whitespace-nowrap text-muted`}>{f.c.creado ? cuando(f.c.creado) : "–"}</td>
                      <td className={`${td} w-8 text-right text-muted group-hover:text-ink`} aria-hidden>
                        →
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {filas.length !== todas.length && (
              <p aria-live="polite" className="text-[13px] text-muted">
                {filas.length} of {todas.length} shown
              </p>
            )}
          </>
        ))}
    </main>
  );
}

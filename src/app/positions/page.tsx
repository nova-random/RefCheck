"use client";
// Jobs: the open positions and what is pending for the recruiter in each one, highest-priority validations first.
import Link from "next/link";
import { useMemo } from "react";
import { Aviso, btn1, btn2, Cargando, Chip, MarcaSimulado, Spinner, tarjeta } from "@/components/ui";
import { api, usePosiciones } from "@/lib/client";
import { dondePublicada, posicionSimulada, type Posicion } from "@/lib/positions";
import { prioridad } from "@/lib/priority";

function resumen(p: Posicion) {
  const ps = p.candidatos.map((c) => prioridad(c, p.requisitos));
  return {
    total: p.candidatos.length,
    comprobados: p.candidatos.filter((c) => c.estado === "listo").length,
    primero: ps.filter((x) => x.nivel === "alta").length,
    validar: ps.filter((x) => x.nivel === "media").length,
    sinComprobar: ps.filter((x) => x.nivel === "sin_comprobar").length,
    altoRiesgo: p.candidatos.filter((c) => c.resultado?.veredicto === "Alto riesgo").length,
    conReferentes: p.candidatos.filter((c) => (c.resultado?.referentes.length ?? 0) > 0).length,
  };
}

export default function Posiciones() {
  const { posiciones, error, recargar } = usePosiciones();
  const filas = useMemo(() => (posiciones ?? []).map((p) => ({ p, r: resumen(p) })), [posiciones]);
  const tot = filas.reduce(
    (a, { r }) => ({
      total: a.total + r.total,
      comprobados: a.comprobados + r.comprobados,
      primero: a.primero + r.primero,
      altoRiesgo: a.altoRiesgo + r.altoRiesgo,
      conReferentes: a.conReferentes + r.conReferentes,
    }),
    { total: 0, comprobados: 0, primero: 0, altoRiesgo: 0, conReferentes: 0 },
  );

  async function restablecer() {
    if (!confirm("Go back to the sample positions? Any positions you imported or created will be lost.")) return;
    await api("/api/reset", { method: "POST" });
    recargar();
  }

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-6 pb-14 pt-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex min-w-72 flex-1 flex-col gap-1.5">
          <h1 className="text-3xl font-bold tracking-[-0.02em]">My jobs</h1>
          <p className="text-[15px] text-muted">
            {posiciones
              ? `The ${posiciones.length} ${posiciones.length === 1 ? "job" : "jobs"} you are hiring for, with ${tot.total} ${tot.total === 1 ? "applicant" : "applicants"} in all. Open a job to see who applied and how their CV checks out.`
              : "The jobs you are hiring for. Open one to see who applied and how their CV checks out."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Link href="/import#mano" className={btn2}>
            Create manually
          </Link>
          <Link href="/import" className={btn1}>
            <svg aria-hidden width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M8 2v8M5 7l3 3 3-3M3 10v3h10v-3" />
            </svg>
            Import jobs
          </Link>
        </div>
      </div>

      {error && <Aviso>{error}</Aviso>}
      {!posiciones && !error && <Cargando />}

      {posiciones && (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Cifra titulo="Applicants checked" valor={tot.comprobados} de={tot.total} />
            <Cifra
              titulo="Validate first"
              valor={tot.primero}
              nota={tot.altoRiesgo ? `${tot.altoRiesgo} high risk` : undefined}
              rojo
            />
            <Cifra titulo="With someone in the network who can confirm" valor={tot.conReferentes} de={tot.total} />
          </div>

          {posiciones.length === 0 ? (
            <div className={`${tarjeta} flex flex-col items-center gap-3 p-10 text-center`}>
              <p className="text-lg font-semibold">No positions yet</p>
              <p className="max-w-md text-sm text-muted">
                Bring in your postings from your ATS or careers page, or upload the job description.
              </p>
              <Link href="/import" className={btn1}>
                Import positions
              </Link>
            </div>
          ) : (
            <>
              <div className="hidden overflow-hidden rounded-panel border border-rule bg-surface shadow-soft md:block">
                <table className="w-full border-separate border-spacing-0 text-left">
                  <thead>
                    <tr className="text-[13px] font-semibold text-muted">
                      <th scope="col" className="border-b border-rule px-4 py-3.5">Job</th>
                      <th scope="col" className="border-b border-rule px-4 py-3.5 text-right">Applicants</th>
                      <th scope="col" className="border-b border-rule px-4 py-3.5">Checked</th>
                      <th scope="col" className="border-b border-rule px-4 py-3.5">Waiting on you</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filas.map(({ p, r }) => (
                      <tr key={p.id} className="group hover:bg-none-tint">
                        <th scope="row" className="border-b border-rule px-4 py-3 font-normal group-last:border-0">
                          <Link href={`/positions/${p.id}`} className="flex min-h-11 flex-col justify-center hover:text-accent">
                            <span className="flex flex-wrap items-center gap-2 text-[15px] font-semibold">
                              {p.titulo}
                              {posicionSimulada(p) && <MarcaSimulado motivo={posicionSimulada(p)!} />}
                            </span>
                            <span className="text-[13px] text-muted">
                              {[p.departamento, p.ubicacion].filter(Boolean).join(" · ")}
                              {dondePublicada(p) && ` · on ${dondePublicada(p)}`}
                            </span>
                          </Link>
                        </th>
                        <td className="border-b border-rule px-4 py-3 text-right text-[15px] font-semibold tabular-nums group-last:border-0">
                          {r.total}
                        </td>
                        <td className="border-b border-rule px-4 py-3 group-last:border-0">
                          {r.total ? (
                            <div className="flex items-center gap-2.5 whitespace-nowrap">
                              <div aria-hidden className="h-1.5 w-14 overflow-hidden rounded bg-rule">
                                <div className="h-1.5 bg-ink" style={{ width: `${(r.comprobados / r.total) * 100}%` }} />
                              </div>
                              <span className="text-sm tabular-nums">
                                {r.comprobados} of {r.total}
                              </span>
                            </div>
                          ) : (
                            <span className="text-sm text-muted">No candidates yet</span>
                          )}
                        </td>
                        <td className="border-b border-rule px-4 py-3 group-last:border-0">
                          <Pendiente p={p} r={r} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-col gap-2.5 md:hidden">
                {filas.map(({ p, r }) => (
                  <Link key={p.id} href={`/positions/${p.id}`} className={`${tarjeta} flex flex-col gap-2.5 p-4`}>
                    <span className="flex justify-between gap-3">
                      <span className="flex flex-wrap items-center gap-2 text-base font-semibold">
                        {p.titulo}
                        {posicionSimulada(p) && <MarcaSimulado motivo={posicionSimulada(p)!} />}
                      </span>
                      <span className="whitespace-nowrap text-sm text-muted">
                        {r.comprobados} of {r.total}
                      </span>
                    </span>
                    <Pendiente p={p} r={r} dentroDeEnlace />
                  </Link>
                ))}
              </div>
            </>
          )}

          <button onClick={restablecer} className="self-start text-[13px] text-muted underline-offset-2 hover:underline">
            Back to the sample positions
          </button>
        </>
      )}
    </main>
  );
}

function Cifra({ titulo, valor, de, nota, rojo }: { titulo: string; valor: number; de?: number; nota?: string; rojo?: boolean }) {
  return (
    <div className={`${tarjeta} flex flex-col gap-1 px-5 py-4`}>
      <span className="text-[13px] text-muted">{titulo}</span>
      <span className="text-[28px] font-bold tracking-[-0.02em]">
        {valor}{" "}
        {de !== undefined && <span className="text-[15px] font-medium text-muted">of {de}</span>}
        {nota && <span className={`text-[15px] font-medium ${rojo ? "text-risk" : "text-muted"}`}>{nota}</span>}
      </span>
    </div>
  );
}

function Pendiente({ p, r, dentroDeEnlace }: { p: Posicion; r: ReturnType<typeof resumen>; dentroDeEnlace?: boolean }) {
  const chips = [];
  if (p.requisitosEstado === "leyendo")
    chips.push(
      <span key="l" className="inline-flex items-center gap-2 text-sm text-muted">
        <Spinner /> Reading the posting
      </span>,
    );
  if (r.primero) chips.push(<Chip key="a" tono="riesgo">{r.primero} validate first</Chip>);
  if (r.validar) chips.push(<Chip key="m" tono="revisar">{r.validar} to validate</Chip>);
  if (r.sinComprobar) chips.push(<Chip key="s" tono="ninguno">{r.sinComprobar} not checked</Chip>);
  if (!r.total && dentroDeEnlace) return <span className="text-sm font-semibold text-accent">Add candidates</span>;
  if (!r.total)
    return (
      <Link href={`/positions/${p.id}/add`} className="text-sm font-semibold text-accent hover:underline">
        Add candidates
      </Link>
    );
  if (!chips.length) return <span className="text-sm text-muted">Nothing pending</span>;
  return <div className="flex flex-wrap gap-1.5">{chips}</div>;
}

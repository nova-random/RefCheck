"use client";
// Jobs: the open positions and what is pending for the recruiter in each one, highest-priority validations first.
import Link from "next/link";
import { useMemo } from "react";
import { Aviso, BarraVeredictos, btn1, btn2, Cargando, Chip, filaTabla, pagina, Spinner, tabla, tarjeta, td, th, tTitulo } from "@/components/ui";
import { api, usePosiciones } from "@/lib/client";
import { dondePublicada, type Posicion } from "@/lib/positions";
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
    revisar: p.candidatos.filter((c) => c.resultado?.veredicto === "Revisar").length,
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
    <main className={`${pagina} gap-5`}>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className={tTitulo}>Jobs</h1>
        <div className="flex flex-wrap gap-2">
          <Link href="/import#mano" className={btn2}>
            Create manually
          </Link>
          <Link href="/import" className={btn1}>
            <span aria-hidden className="text-[15px] leading-none">+</span> Add job
          </Link>
        </div>
      </header>

      {error && <Aviso>{error}</Aviso>}
      {!posiciones && !error && <Cargando />}

      {posiciones &&
        (posiciones.length === 0 ? (
          <div className="flex flex-col items-center gap-1.5 border-t border-rule py-16 text-center">
            <p className="text-[15px] font-semibold">No jobs yet</p>
            <p className="max-w-md text-[14px] text-muted">Bring in your postings from your ATS or careers page, or upload the job description.</p>
            <Link href="/import" className={`${btn1} mt-2`}>
              Add job
            </Link>
          </div>
        ) : (
          <>
            <div className={`${tarjeta} overflow-x-auto px-6 py-1`}>
              <table className={`${tabla} min-w-[720px]`}>
                <thead>
                  <tr>
                    <th scope="col" className={th}>Job</th>
                    <th scope="col" className={th}>Team</th>
                    <th scope="col" className={`${th} text-right`}>Applicants</th>
                    <th scope="col" className={th}>Verdicts</th>
                    <th scope="col" className={th}>Waiting on you</th>
                    <th scope="col" className={th}>
                      <span className="sr-only">Open</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filas.map(({ p, r }) => (
                    <tr key={p.id} className={filaTabla}>
                      <th scope="row" className={`${td} whitespace-nowrap font-normal`}>
                        {/* The whole row opens the job; the link's ::after covers it. */}
                        <Link href={`/positions/${p.id}`} className="font-semibold text-ink after:absolute after:inset-0">
                          {p.titulo}
                        </Link>
                      </th>
                      <td className={`${td} whitespace-nowrap text-muted`}>{[p.departamento, p.ubicacion, dondePublicada(p) && `on ${dondePublicada(p)}`].filter(Boolean).join(" · ")}</td>
                      <td className={`${td} text-right tabular-nums`}>{r.total}</td>
                      <td className={td}>
                        <span className="flex items-center gap-2.5">
                          <BarraVeredictos ok={r.total - r.altoRiesgo - r.revisar - r.sinComprobar} revisar={r.revisar} riesgo={r.altoRiesgo} sin={r.sinComprobar} className="w-24 shrink-0" />
                          <span className="whitespace-nowrap text-[13px] tabular-nums text-muted">{r.total ? `${r.comprobados} of ${r.total} checked` : ""}</span>
                        </span>
                      </td>
                      <td className={td}>
                        <span className="relative z-10">
                          <Pendiente p={p} r={r} />
                        </span>
                      </td>
                      <td className={`${td} w-8 text-right text-muted group-hover:text-ink`} aria-hidden>
                        →
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 text-[13px] text-muted">
              <span>
                {posiciones.length} {posiciones.length === 1 ? "job" : "jobs"}, {tot.total} {tot.total === 1 ? "applicant" : "applicants"}
              </span>
              <button onClick={restablecer} className="underline-offset-2 hover:text-ink hover:underline">
                Reset to the sample jobs
              </button>
            </div>
          </>
        ))}
    </main>
  );
}

function Pendiente({ p, r }: { p: Posicion; r: ReturnType<typeof resumen> }) {
  const chips = [];
  if (p.requisitosEstado === "leyendo")
    chips.push(
      <span key="l" className="inline-flex items-center gap-2 text-[13px] text-muted">
        <Spinner /> Reading the posting
      </span>,
    );
  // The same states as everywhere else (DESIGN.md §4): high risk and needs review wait on the recruiter.
  if (r.altoRiesgo) chips.push(<Chip key="a" tono="riesgo">{r.altoRiesgo} high risk</Chip>);
  if (r.revisar) chips.push(<Chip key="m" tono="revisar">{r.revisar} {r.revisar === 1 ? "needs" : "need"} review</Chip>);
  if (r.sinComprobar) chips.push(<Chip key="s" tono="ninguno">{r.sinComprobar} not checked</Chip>);
  if (!r.total)
    return (
      <Link href={`/positions/${p.id}/add`} className="text-[13px] font-semibold text-accent hover:underline">
        Add candidates
      </Link>
    );
  if (!chips.length) return <span className="text-[13px] text-muted">Nothing pending</span>;
  return <span className="pointer-events-none flex flex-wrap gap-1.5">{chips}</span>;
}

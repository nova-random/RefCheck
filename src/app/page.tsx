"use client";
// Home, in two blocks. "Today": how many candidates need the recruiter, who they are and why, beside the
// running totals. "Jobs": one widget per job with how its applicants split by verdict.
import Link from "next/link";
import { useMemo, useState } from "react";
import { DecisionBadge } from "@/components/DecisionControl";
import { Aviso, BarraVeredictos, btn1, btn2, Cargando, ChipVeredicto, Estado, filaTabla, pagina, Spinner, tabla, tarjeta, td, th, tSeccion } from "@/components/ui";
import { api, usePosiciones } from "@/lib/client";
import { filasCandidatos, veredictosPorTrabajo, type FilaCandidato } from "@/lib/dashboard";
import { useDecisions } from "@/lib/decisions";

const ORDEN_NIVEL = { alta: 0, sin_comprobar: 1, media: 2, baja: 3 } as const;
const clave = (f: FilaCandidato) => `${f.p.id}:${f.c.id}`;
const perfil = (f: FilaCandidato) => `/positions/${f.p.id}/candidates/${f.c.id}`;
const plural = (n: number, uno: string, varios = `${uno}s`) => `${n} ${n === 1 ? uno : varios}`;
const mayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export default function Inicio() {
  const { posiciones, error, recargar } = usePosiciones();
  const { getDecision } = useDecisions();
  const [comprobando, setComprobando] = useState<string | null>(null);
  const [fallo, setFallo] = useState<string | null>(null);

  const d = useMemo(() => {
    if (!posiciones) return null;
    const todas = filasCandidatos(posiciones).sort(
      (a, b) => ORDEN_NIVEL[a.prioridad.nivel] - ORDEN_NIVEL[b.prioridad.nivel] || b.prioridad.puntos - a.prioridad.puntos,
    );
    return {
      todas,
      atencion: todas.filter((f) => f.prioridad.nivel !== "baja"),
      listos: todas.filter((f) => f.prioridad.nivel === "baja").length,
      comprobados: todas.filter((f) => f.c.estado === "listo" && f.c.resultado).length,
      riesgo: todas.filter((f) => f.c.resultado?.veredicto === "Alto riesgo").length,
      trabajos: veredictosPorTrabajo(posiciones),
    };
  }, [posiciones]);

  async function comprobar(f: FilaCandidato) {
    setComprobando(clave(f));
    setFallo(null);
    try {
      await api(`/api/positions/${f.p.id}/candidates/${f.c.id}/check`, { method: "POST", body: new FormData() });
      await recargar();
    } catch (e) {
      setFallo((e as Error).message);
    } finally {
      setComprobando(null);
    }
  }

  return (
    <main className={`${pagina} gap-10`}>
      {error && <Aviso>{error}</Aviso>}
      {fallo && <Aviso>{fallo}</Aviso>}
      {!posiciones && !error && <Cargando />}

      {d && posiciones?.length === 0 && (
        <section className={`${tarjeta} flex flex-col items-start gap-3 p-8`}>
          <h1 className={tSeccion}>Start with your open jobs</h1>
          <p className="max-w-lg text-sm leading-relaxed text-muted">
            Import your postings or paste a job description. Add the applicants and every claim in their CV is checked for you.
          </p>
          <Link href="/import" className={btn1}>
            Add job
          </Link>
        </section>
      )}

      {d && d.todas.length > 0 && (
        <section aria-labelledby="t-hoy" className="flex flex-col gap-5">
          <h1 id="t-hoy" className="max-w-4xl text-[48px] font-semibold leading-[1.07] tracking-[-0.025em] max-lg:text-[40px] max-sm:text-[30px]">
            {d.atencion.length ? `${plural(d.atencion.length, "candidate")} ${d.atencion.length === 1 ? "needs" : "need"} a look.` : "Nothing needs you today."}{" "}
            <span className="text-muted">
              {d.listos ? `${d.listos} ${d.listos === 1 ? "is" : "are"} clear to interview.` : `${d.comprobados} of ${d.todas.length} CVs checked.`}
            </span>
          </h1>
          <p className="flex flex-wrap gap-x-6 gap-y-1 text-[17px]">
            {d.riesgo > 0 && <Cifra href="/candidates?status=high-risk">{d.riesgo} high risk</Cifra>}
            <Cifra href="/candidates?status=ready">{d.listos} clear to interview</Cifra>
            <Cifra href="/candidates">
              {d.comprobados} of {d.todas.length} CVs checked
            </Cifra>
          </p>
          <div className="mt-8 flex min-w-0 flex-col gap-4">
              <h2 className={tSeccion}>Waiting on you.</h2>
              {d.atencion.length === 0 ? (
                <p className="text-[15px] text-muted">Nothing is waiting on you. Every checked CV holds up.</p>
              ) : (
                <div className={`${tarjeta} overflow-x-auto px-6 py-1`}>
                  <table className={tabla}>
                    <thead>
                      <tr>
                        <th scope="col" className={th}>Candidate</th>
                        <th scope="col" className={th}>Why</th>
                        <th scope="col" className={th}>Job</th>
                        <th scope="col" className={`${th} text-right`}>
                          <span className="sr-only">Action</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {d.atencion.map((f) => {
                        const sin = f.prioridad.nivel === "sin_comprobar";
                        return (
                          <tr key={clave(f)} className={filaTabla}>
                            <th scope="row" className={`${td} whitespace-nowrap font-normal`}>
                              <span className="flex items-center gap-2">
                                {/* The whole row opens the candidate; the link's ::after covers it. */}
                                <Link href={sin ? `/positions/${f.p.id}` : perfil(f)} className="font-semibold text-ink after:absolute after:inset-0">
                                  {f.c.nombre}
                                </Link>
                                <ChipVeredicto veredicto={f.c.resultado?.veredicto ?? null} />
                                <DecisionBadge decision={getDecision(f.p.id, f.c.id)} />
                              </span>
                            </th>
                            <td className={`${td} max-w-[22rem] text-muted`}>
                              <span className="line-clamp-1" title={sin ? undefined : f.prioridad.titular}>
                                {sin ? (f.c.estado === "error" ? (f.c.error ?? "The CV couldn't be read") : "CV received, not checked yet") : mayuscula(f.prioridad.titular)}
                              </span>
                            </td>
                            <td className={`${td} whitespace-nowrap text-muted`}>{f.p.titulo}</td>
                            <td className={`${td} text-right`}>
                              {sin && f.c.estado !== "error" ? (
                                <button type="button" onClick={() => comprobar(f)} disabled={comprobando === clave(f)} className={`${btn2} relative z-10`}>
                                  {comprobando === clave(f) && <Spinner />}
                                  {comprobando === clave(f) ? "Checking" : "Check CV"}
                                </button>
                              ) : (
                                <span aria-hidden className="text-muted group-hover:text-ink">
                                  →
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
          </div>
        </section>
      )}

      {d && d.trabajos.length > 0 && (
        <section aria-labelledby="t-resumen" className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3">
            <h2 id="t-resumen" className={tSeccion}>
              Your jobs.
            </h2>
            <Link href="/positions" className={btn2}>
              All jobs
            </Link>
          </div>
          <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {d.trabajos.map(({ p, n }) => {
              const total = p.candidatos.length;
              return (
                <li key={p.id} className={`${tarjeta} group relative flex flex-col gap-4 p-6 transition-shadow duration-200 hover:shadow-[0_8px_30px_-12px_rgb(0_0_0/0.18)]`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 flex-col">
                      <Link href={`/positions/${p.id}`} className="truncate text-[19px] font-semibold tracking-[-0.015em] after:absolute after:inset-0">
                        {p.titulo}
                      </Link>
                      <span className="truncate text-[14px] text-muted">{[p.departamento, p.ubicacion].filter(Boolean).join(" · ")}</span>
                    </div>
                    <span aria-hidden className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-side text-[15px] text-ink/70 group-hover:bg-ink group-hover:text-surface">›</span>
                  </div>
                  <p className="text-[32px] font-semibold leading-none tracking-[-0.02em] tabular-nums">
                    {total} <span className="text-[14px] font-normal tracking-normal text-muted">{total === 1 ? "applicant" : "applicants"}</span>
                  </p>
                  <BarraVeredictos ok={n.Consistente} revisar={n.Revisar} riesgo={n["Alto riesgo"]} sin={n.sin} />
                  <div className="flex min-h-5 flex-wrap gap-x-4 gap-y-1">
                    {n["Alto riesgo"] > 0 && <Estado tono="riesgo">{n["Alto riesgo"]} high risk</Estado>}
                    {n.Revisar > 0 && <Estado tono="revisar">{n.Revisar} to review</Estado>}
                    {n.sin > 0 && <Estado tono="ninguno">{n.sin} not checked</Estado>}
                    {total > 0 && !n["Alto riesgo"] && !n.Revisar && !n.sin && <Estado tono="ok">{plural(total, "CV")} consistent</Estado>}
                    {total === 0 && <span className="text-[13px] text-muted">No applicants yet</span>}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </main>
  );
}

/** A figure said as a link to the list behind it, the way a product page says "Learn more ›". */
function Cifra({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="text-accent hover:underline">
      {children} <span aria-hidden>›</span>
    </Link>
  );
}

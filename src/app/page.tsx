"use client";
// Overview: where the recruiter lands after signing in. Three figures, how much of what the CVs say holds
// up, each job's applicants by verdict, and what needs someone now. Deliberately short: the detail lives
// inside each job.
import Link from "next/link";
import { useMemo } from "react";
import { COLOR, FilasApiladas, Leyenda } from "@/components/charts";
import { Aviso, btn1, Cargando } from "@/components/ui";
import { usePosiciones } from "@/lib/client";
import { alertas, cifras, filasCandidatos, lineas, veredictosPorTrabajo, type Alerta } from "@/lib/dashboard";

const pct = (v: number, t: number) => (t ? Math.round((v / t) * 100) : 0);

const PARTES_VEREDICTO = [
  { texto: "Consistent", color: COLOR.bien },
  { texto: "Review", color: COLOR.aviso },
  { texto: "High risk", color: COLOR.grave },
  { texto: "Not checked", color: COLOR.vacio },
];

export default function Overview() {
  const { posiciones, error } = usePosiciones();
  const d = useMemo(() => {
    if (!posiciones) return null;
    const filas = filasCandidatos(posiciones);
    const l = lineas(filas);
    return {
      cifras: cifras(posiciones, filas),
      alertas: alertas(posiciones, filas),
      lineas: l,
      totalLineas: l.confirmada + l.corroborable + l.no_verificable + l.contradicha,
      veredictos: veredictosPorTrabajo(posiciones),
    };
  }, [posiciones]);

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-10 px-6 pb-20 pt-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex min-w-72 flex-1 flex-col gap-1.5">
          <h1 className="text-[34px] font-bold leading-tight tracking-[-0.03em]">Overview</h1>
          <p className="text-[16px] text-muted">
            {d && d.cifras.candidatos
              ? `You are hiring for ${d.cifras.trabajos} ${d.cifras.trabajos === 1 ? "job" : "jobs"}, with ${d.cifras.candidatos} ${d.cifras.candidatos === 1 ? "applicant" : "applicants"} in all.`
              : "How your hiring is going, and what needs you."}
          </p>
        </div>
        <Link href="/positions" className={btn1}>
          Go to my jobs
        </Link>
      </header>

      {error && <Aviso>{error}</Aviso>}
      {!posiciones && !error && <Cargando />}

      {posiciones && d && posiciones.length === 0 && (
        <section className="flex flex-col items-start gap-3 rounded-panel bg-surface p-8 shadow-soft">
          <h2 className="text-lg font-semibold">Start with your jobs</h2>
          <p className="max-w-lg text-sm text-muted">
            Bring in the jobs you are hiring for. Add applicants and every line of their CVs gets checked before the interview.
          </p>
          <Link href="/import" className={btn1}>
            Import jobs
          </Link>
        </section>
      )}

      {posiciones && d && posiciones.length > 0 && (
        <>
          <section aria-label="Key figures" className="grid grid-cols-1 gap-8 border-y border-rule py-8 sm:grid-cols-3">
            <Cifra titulo="CVs checked" valor={d.cifras.comprobados} de={d.cifras.candidatos} />
            <Cifra titulo="CV lines verified" valor={d.lineas.confirmada} de={d.totalLineas} />
            <Cifra titulo="Applicants to look at first" valor={d.cifras.validarPrimero} nota={d.cifras.altoRiesgo ? `${d.cifras.altoRiesgo} high risk` : "None at high risk"} />
          </section>

          <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <section aria-labelledby="t-lineas" className="flex flex-col gap-5">
              <Titulo id="t-lineas" titulo="What the CVs say" nota="Every job a CV lists, against the network's records" />
              <div className="flex items-center gap-6">
                <Anillo valor={d.lineas.confirmada} de={d.totalLineas} />
                <ul className="flex flex-1 flex-col gap-2.5 text-sm">
                  <Linea color={COLOR.bien} texto="Confirmed" valor={d.lineas.confirmada} />
                  <Linea color={COLOR.azulMedio} texto="Someone can confirm" valor={d.lineas.corroborable} />
                  <Linea color={COLOR.vacio} texto="Couldn't verify" valor={d.lineas.no_verificable} />
                  <Linea color={COLOR.grave} texto="Contradicted" valor={d.lineas.contradicha} />
                </ul>
              </div>
            </section>

            <section aria-labelledby="t-trabajos" className="flex flex-col gap-5">
              <Titulo id="t-trabajos" titulo="Applicants by job" nota="What the check said about each one. Open a job to see them." />
              <FilasApiladas
                unidad={["applicant", "applicants"]}
                partes={PARTES_VEREDICTO}
                filas={d.veredictos.map(({ p, n }) => ({
                  id: p.id,
                  texto: p.titulo,
                  href: `/positions/${p.id}`,
                  valores: [n.Consistente, n.Revisar, n["Alto riesgo"], n.sin],
                }))}
              />
              <Leyenda partes={PARTES_VEREDICTO} />
            </section>
          </div>

          <section aria-labelledby="t-avisos" className="flex flex-col gap-4">
            <Titulo id="t-avisos" titulo="Needs you" nota={d.alertas.length ? undefined : "Nothing is waiting for you right now."} />
            {d.alertas.length > 0 && (
              <ul className="overflow-hidden rounded-panel bg-surface shadow-soft">
                {d.alertas.slice(0, 5).map((a) => (
                  <FilaAlerta key={a.id} a={a} />
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </main>
  );
}

function Titulo({ id, titulo, nota }: { id: string; titulo: string; nota?: string }) {
  return (
    <div className="flex flex-col gap-1">
      <h2 id={id} className="text-xl font-bold tracking-[-0.015em]">
        {titulo}
      </h2>
      {nota && <p className="text-sm text-muted">{nota}</p>}
    </div>
  );
}

function Cifra({ titulo, valor, de, nota }: { titulo: string; valor: number; de?: number; nota?: string }) {
  return (
    <div className="flex flex-col gap-1">
      <p className="text-sm text-muted">{titulo}</p>
      <p className="text-[52px] font-bold leading-none tracking-[-0.04em] tabular-nums">
        {valor}
        {de !== undefined && <span className="ml-1.5 text-xl font-medium tracking-normal text-muted">of {de}</span>}
      </p>
      <p className="text-sm text-muted">{nota ?? (de !== undefined ? `${pct(valor, de)}%` : "")}</p>
    </div>
  );
}

/** A ring: the share of CV lines the network confirms. */
function Anillo({ valor, de }: { valor: number; de: number }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  const p = de ? valor / de : 0;
  return (
    <svg width="136" height="136" viewBox="0 0 136 136" role="img" aria-label={`${pct(valor, de)}% of CV lines confirmed`} className="shrink-0">
      <circle cx="68" cy="68" r={r} fill="none" stroke="var(--color-rule)" strokeWidth="12" />
      <circle
        cx="68"
        cy="68"
        r={r}
        fill="none"
        stroke="var(--color-ok)"
        strokeWidth="12"
        strokeLinecap="round"
        strokeDasharray={`${c * p} ${c}`}
        transform="rotate(-90 68 68)"
      />
      <text x="68" y="66" textAnchor="middle" dominantBaseline="middle" className="fill-ink text-[28px] font-bold" style={{ letterSpacing: "-0.03em" }}>
        {pct(valor, de)}%
      </text>
      <text x="68" y="88" textAnchor="middle" className="fill-muted text-[11px]">
        confirmed
      </text>
    </svg>
  );
}

function Linea({ color, texto, valor }: { color: string; texto: string; valor: number }) {
  return (
    <li className="flex items-center gap-2.5">
      <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: color }} />
      <span className="flex-1 text-muted">{texto}</span>
      <span className="font-semibold tabular-nums">{valor}</span>
    </li>
  );
}

function FilaAlerta({ a }: { a: Alerta }) {
  return (
    <li className="border-t border-rule first:border-0">
      <Link href={a.href} className="group flex items-center gap-4 px-5 py-4 hover:bg-none-tint">
        <span aria-hidden className={`h-2.5 w-2.5 shrink-0 rounded-full ${a.tono === "rojo" ? "bg-risk" : a.tono === "ambar" ? "bg-review" : "bg-control-border"}`} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-[15px] font-semibold">{a.titulo}</span>
          <span className="truncate text-[13px] text-muted">{a.detalle}</span>
        </span>
        <span className="shrink-0 text-sm font-semibold text-ink group-hover:underline">{a.accion}</span>
      </Link>
    </li>
  );
}

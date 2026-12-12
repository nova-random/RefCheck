"use client";
// Home: where the company lands after signing in. What is validated, what is still pending, what needs
// someone now (alerts) and what happened lately (notifications).
import Link from "next/link";
import { useMemo, type ReactNode } from "react";
import { Aviso, btn1, Cargando, Chip, enlace, MarcaSimulado, tarjeta } from "@/components/ui";
import { usePosiciones } from "@/lib/client";
import { alertas, cifras, cuando, filasCandidatos, notificaciones, type Alerta, type Aviso as Notificacion } from "@/lib/dashboard";
import { posicionSimulada } from "@/lib/positions";

export default function Home() {
  const { posiciones, error } = usePosiciones();
  const datos = useMemo(() => {
    if (!posiciones) return null;
    const filas = filasCandidatos(posiciones);
    return { filas, cifras: cifras(posiciones, filas), alertas: alertas(posiciones, filas), avisos: notificaciones(posiciones, filas) };
  }, [posiciones]);

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-6 pb-14 pt-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex min-w-72 flex-1 flex-col gap-1.5">
          <h1 className="text-3xl font-bold tracking-tight">Home</h1>
          <p className="text-[15px] text-zinc-500">What is validated in your candidates&apos; CVs, and what still needs you.</p>
        </div>
        <Link href="/import" className={btn1}>
          <svg aria-hidden width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M8 2v8M5 7l3 3 3-3M3 10v3h10v-3" />
          </svg>
          Import positions
        </Link>
      </div>

      {error && <Aviso>{error}</Aviso>}
      {!posiciones && !error && <Cargando />}

      {posiciones && datos && posiciones.length === 0 && (
        <div className={`${tarjeta} flex flex-col items-center gap-3 p-10 text-center`}>
          <p className="text-lg font-semibold">Start with your jobs</p>
          <p className="max-w-md text-sm text-zinc-500">
            Import your open positions from your ATS, LinkedIn or InfoJobs. Then add candidates and we check every CV against the
            network before the interview.
          </p>
          <Link href="/import" className={btn1}>
            Import positions
          </Link>
        </div>
      )}

      {posiciones && datos && posiciones.length > 0 && (
        <>
          <section aria-label="Summary" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Cifra
              titulo="Requirements validated"
              valor={datos.cifras.requisitosValidados}
              de={datos.cifras.requisitos}
              nota="across checked CVs"
              barra
            />
            <Cifra titulo="Candidates checked" valor={datos.cifras.comprobados} de={datos.cifras.candidatos} href="/candidates" barra />
            <Cifra
              titulo="CV lines pending"
              valor={datos.cifras.lineasPendientes}
              nota={datos.cifras.lineasContradichas ? `${datos.cifras.lineasContradichas} contradicted` : "nobody has confirmed them yet"}
              rojo={datos.cifras.lineasContradichas > 0}
              href="/candidates?status=pending-lines"
            />
            <Cifra
              titulo="Validate first"
              valor={datos.cifras.validarPrimero}
              nota={datos.cifras.altoRiesgo ? `${datos.cifras.altoRiesgo} high risk` : "nothing urgent"}
              rojo={datos.cifras.altoRiesgo > 0}
              href="/candidates?status=first"
            />
          </section>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
            <section aria-labelledby="alertas" className={`${tarjeta} flex flex-col lg:col-span-3`}>
              <Cabecera id="alertas" titulo="Alerts" cuenta={datos.alertas.length} />
              {datos.alertas.length ? (
                <ul className="divide-y divide-stone-100">
                  {datos.alertas.slice(0, 8).map((a) => (
                    <FilaAlerta key={a.id} a={a} />
                  ))}
                </ul>
              ) : (
                <p className="px-5 pb-5 text-sm text-zinc-500">Nothing needs you right now.</p>
              )}
              {datos.alertas.length > 8 && (
                <p className="border-t border-stone-100 px-5 py-3 text-[13px] text-zinc-500">
                  And {datos.alertas.length - 8} more. Open <Link href="/candidates" className="font-semibold text-blue-800 hover:text-blue-950">Candidates</Link> to see them all.
                </p>
              )}
            </section>

            <section aria-labelledby="avisos" className={`${tarjeta} flex flex-col lg:col-span-2`}>
              <Cabecera id="avisos" titulo="Notifications" />
              {datos.avisos.length ? (
                <ol className="flex flex-col px-5 pb-4">
                  {datos.avisos.map((n) => (
                    <FilaAviso key={n.id} n={n} />
                  ))}
                </ol>
              ) : (
                <p className="px-5 pb-5 text-sm text-zinc-500">No activity yet.</p>
              )}
            </section>
          </div>

          <section aria-labelledby="trabajos" className={`${tarjeta} flex flex-col`}>
            <div className="flex items-center justify-between gap-3 px-5 pt-4">
              <h2 id="trabajos" className="text-base font-semibold">
                Your jobs
              </h2>
              <Link href="/positions" className={enlace}>
                See all jobs
              </Link>
            </div>
            <ul className="divide-y divide-stone-100">
              {posiciones.slice(0, 6).map((p) => {
                const filas = datos.filas.filter((f) => f.p.id === p.id);
                const comprobados = filas.filter((f) => f.c.estado === "listo").length;
                const primero = filas.filter((f) => f.prioridad.nivel === "alta").length;
                const coberturas = filas.flatMap((f) => (f.c.resultado ? f.prioridad.coberturas : []));
                const validados = coberturas.filter((x) => x.estado === "confirmado").length;
                return (
                  <li key={p.id}>
                    <Link href={`/positions/${p.id}`} className="flex min-h-14 flex-wrap items-center gap-x-6 gap-y-1.5 px-5 py-3 hover:bg-stone-50">
                      <span className="flex min-w-48 flex-1 flex-wrap items-center gap-2 text-[15px] font-semibold">
                        {p.titulo}
                        {posicionSimulada(p) && <MarcaSimulado motivo={posicionSimulada(p)!} />}
                      </span>
                      <span className="text-sm tabular-nums text-zinc-600">
                        {comprobados} of {filas.length} checked
                      </span>
                      <span className="text-sm tabular-nums text-zinc-600">
                        {coberturas.length ? `${validados} of ${coberturas.length} requirements validated` : "No requirements validated yet"}
                      </span>
                      {primero ? <Chip tono="rojo">{primero} validate first</Chip> : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        </>
      )}
    </main>
  );
}

function Cabecera({ id, titulo, cuenta }: { id: string; titulo: string; cuenta?: number }) {
  return (
    <div className="flex items-center gap-2 px-5 pb-2 pt-4">
      <h2 id={id} className="text-base font-semibold">
        {titulo}
      </h2>
      {cuenta ? <span className="rounded-full bg-zinc-900 px-2 py-0.5 text-xs font-semibold tabular-nums text-white">{cuenta}</span> : null}
    </div>
  );
}

function Cifra({
  titulo,
  valor,
  de,
  nota,
  rojo,
  barra,
  href,
}: {
  titulo: string;
  valor: number;
  de?: number;
  nota?: string;
  rojo?: boolean;
  barra?: boolean;
  href?: string;
}) {
  const contenido: ReactNode = (
    <>
      <span className="text-[13px] text-zinc-500">{titulo}</span>
      <span className="text-[28px] font-bold tracking-tight tabular-nums">
        {valor} {de !== undefined && <span className="text-[15px] font-medium text-zinc-500">of {de}</span>}
      </span>
      {barra && de ? (
        <span aria-hidden className="h-1.5 w-full overflow-hidden rounded bg-stone-200">
          <span className="block h-1.5 bg-zinc-900" style={{ width: `${Math.min(100, (valor / de) * 100)}%` }} />
        </span>
      ) : null}
      {nota && <span className={`text-[13px] ${rojo ? "font-semibold text-red-700" : "text-zinc-500"}`}>{nota}</span>}
    </>
  );
  const clase = `${tarjeta} flex flex-col gap-1.5 px-5 py-4`;
  return href ? (
    <Link href={href} className={`${clase} hover:border-stone-300 hover:bg-stone-50`}>
      {contenido}
    </Link>
  ) : (
    <div className={clase}>{contenido}</div>
  );
}

const PUNTO: Record<Alerta["tono"], string> = { rojo: "bg-red-600", ambar: "bg-amber-500", gris: "bg-zinc-400" };

function FilaAlerta({ a }: { a: Alerta }) {
  return (
    <li>
      <Link href={a.href} className="flex min-h-14 items-center gap-3 px-5 py-3 hover:bg-stone-50">
        <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${PUNTO[a.tono]}`} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-sm font-semibold">{a.titulo}</span>
          <span className="truncate text-[13px] text-zinc-500">{a.detalle}</span>
        </span>
        <span className="shrink-0 text-sm font-semibold text-blue-800">{a.accion}</span>
      </Link>
    </li>
  );
}

const ICONO: Record<Notificacion["tipo"], string> = {
  trabajo: "M3 6h10v7H3zM6 6V4.5h4V6",
  candidato: "M8 7.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM3.5 13.5c.5-2.3 2.2-3.5 4.5-3.5s4 1.2 4.5 3.5",
  comprobado: "M3.5 8.5 6.5 11.5 12.5 4.5",
  mensaje: "M2.5 4h11v8h-11zM2.5 4 8 8.5 13.5 4",
  respuesta: "M6 4 2.5 7.5 6 11M2.5 7.5h7a4 4 0 0 1 4 4V12",
};

function FilaAviso({ n }: { n: Notificacion }) {
  return (
    <li className="flex gap-3 border-b border-stone-100 py-2.5 last:border-0">
      <span aria-hidden className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-stone-100 text-zinc-600">
        <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d={ICONO[n.tipo]} />
        </svg>
      </span>
      <span className="flex min-w-0 flex-col">
        <Link href={n.href} className="text-sm hover:text-blue-800">
          {n.texto}
        </Link>
        <time dateTime={n.en} className="text-xs text-zinc-500">
          {cuando(n.en)}
        </time>
      </span>
    </li>
  );
}

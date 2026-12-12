"use client";
// Home: where the company lands after signing in. The figures that matter in one band, every CV line by
// line, how far candidates get towards a reference, what the checks found, and what needs someone now.
import Link from "next/link";
import { useMemo, type ReactNode } from "react";
import {
  BarraSegmentada,
  BarrasOrdenadas,
  COLOR,
  COLOR_CELDA,
  Embudo,
  FilasApiladas,
  Leyenda,
  MatrizLineas,
  Medidor,
  NOMBRE_CELDA,
} from "@/components/charts";
import { Aviso, btn1, Cargando, ChipVeredicto } from "@/components/ui";
import { usePosiciones } from "@/lib/client";
import {
  alcance,
  alertas,
  cifras,
  cuando,
  embudo,
  empresasVerificadas,
  filasCandidatos,
  hallazgos,
  lineas,
  matriz,
  notificaciones,
  requisitosPorTrabajo,
  veredictosPorTrabajo,
  type Alerta,
  type Aviso as Notificacion,
  type Celda,
} from "@/lib/dashboard";

const pct = (v: number, t: number) => (t ? Math.round((v / t) * 100) : 0);
const panel = "rounded-xl border border-stone-200/80 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]";
const FILAS_MAPA = 10;
const ORDEN = { alta: 0, media: 1, sin_comprobar: 2, baja: 3 } as const;

const PARTES_VEREDICTO = [
  { texto: "Consistent", color: COLOR.bien },
  { texto: "Review", color: COLOR.aviso },
  { texto: "High risk", color: COLOR.grave },
  { texto: "Not checked", color: COLOR.neutro },
];

const PARTES_REQUISITO = [
  { texto: "Confirmed", color: COLOR.bien },
  { texto: "Someone can confirm", color: COLOR.azul },
  { texto: "In doubt", color: COLOR.aviso },
  { texto: "Not backed", color: COLOR.grave },
];

const ESTADOS_CELDA: Celda["estado"][] = ["confirmada", "corroborable", "no_verificable", "contradicha", "sin_comprobar"];

export default function Home() {
  const { posiciones, error } = usePosiciones();
  const d = useMemo(() => {
    if (!posiciones) return null;
    const filas = filasCandidatos(posiciones);
    const l = lineas(filas);
    const a = alcance(filas);
    const ordenadas = [...filas].sort((x, y) => ORDEN[x.prioridad.nivel] - ORDEN[y.prioridad.nivel] || y.prioridad.puntos - x.prioridad.puntos);
    return {
      cifras: cifras(posiciones, filas),
      alertas: alertas(posiciones, filas),
      avisos: notificaciones(posiciones, filas, 7),
      empresas: empresasVerificadas(filas),
      lineas: l,
      totalLineas: l.confirmada + l.corroborable + l.no_verificable + l.contradicha,
      mapa: matriz(ordenadas),
      alcance: [
        { texto: "Direct contact", valor: a.directa, color: COLOR.azulOscuro },
        { texto: "Two hops away", valor: a.dos_saltos, color: COLOR.azulMedio },
        { texto: "In the network, no path", valor: a.sin_camino, color: COLOR.azulClaro, tinta: "oscuro" as const },
        { texto: "Nobody in the network", valor: a.nadie, color: COLOR.neutro, tinta: "oscuro" as const },
      ],
      embudo: embudo(filas),
      veredictos: veredictosPorTrabajo(posiciones),
      hallazgos: hallazgos(filas),
      requisitos: requisitosPorTrabajo(posiciones, filas),
    };
  }, [posiciones]);

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-6 pb-16 pt-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex min-w-72 flex-1 flex-col gap-1">
          <h1 className="text-[28px] font-bold tracking-tight">Home</h1>
          <p className="text-[15px] text-zinc-500">
            {d && d.cifras.candidatos
              ? `${d.cifras.comprobados} of ${d.cifras.candidatos} CVs checked · ${d.totalLineas} lines verified against the network${d.lineas.contradicha ? ` · ${d.lineas.contradicha} contradicted` : ""}`
              : "What is validated in your candidates' CVs, and what still needs you."}
          </p>
        </div>
        <Link href="/import" className={btn1}>
          <svg aria-hidden width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M8 2v8M5 7l3 3 3-3M3 10v3h10v-3" />
          </svg>
          Import positions
        </Link>
      </header>

      {error && <Aviso>{error}</Aviso>}
      {!posiciones && !error && <Cargando />}

      {posiciones && d && posiciones.length === 0 && (
        <section className={`${panel} flex flex-col items-start gap-3 p-8`}>
          <h2 className="text-lg font-semibold">Start with your jobs</h2>
          <p className="max-w-lg text-sm text-zinc-600">
            Import your open positions from your ATS, LinkedIn or InfoJobs. Add candidates and every line of their CVs gets checked against
            the network before the interview. This page fills up as they do.
          </p>
          <Link href="/import" className={btn1}>
            Import positions
          </Link>
        </section>
      )}

      {posiciones && d && posiciones.length > 0 && (
        <>
          <section aria-label="Summary" className={`${panel} grid grid-cols-2 lg:grid-cols-4`}>
            <Cifra titulo="CVs checked" valor={d.cifras.comprobados} de={d.cifras.candidatos} href="/candidates" medidor={COLOR.azul} />
            <Cifra
              titulo="Requirements validated"
              valor={d.cifras.requisitosValidados}
              de={d.cifras.requisitos}
              nota="across checked CVs"
              medidor={COLOR.bien}
            />
            <Cifra titulo="Employers verified" valor={d.empresas} nota="found in the network registry" />
            <Cifra
              titulo="Validate first"
              valor={d.cifras.validarPrimero}
              nota={d.cifras.altoRiesgo ? `${d.cifras.altoRiesgo} high risk` : "Nothing urgent"}
              rojo={d.cifras.altoRiesgo > 0}
              href="/candidates?status=first"
            />
          </section>

          <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
            <div className="flex min-w-0 flex-col gap-6">
              <Panel
                id="mapa"
                titulo="Every CV, line by line"
                subtitulo="Each square is a job in the CV, oldest to newest. Validate-first candidates on top."
                accion={
                  <Link href="/candidates" className="text-[13px] font-semibold text-blue-800 hover:text-blue-950">
                    All candidates
                  </Link>
                }
              >
                <div className="flex flex-col gap-4">
                  <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                    <p className="flex items-baseline gap-2">
                      <span className="text-4xl font-bold tracking-tight tabular-nums">{pct(d.lineas.confirmada, d.totalLineas)}%</span>
                      <span className="text-[13px] text-zinc-500">
                        of {d.totalLineas} lines confirmed
                      </span>
                    </p>
                    <div className="min-w-56 flex-1">
                      <BarraSegmentada
                        etiqueta="CV lines by result"
                        alto={10}
                        partes={[
                          { texto: "Confirmed", valor: d.lineas.confirmada, color: COLOR.bien },
                          { texto: "Someone can confirm", valor: d.lineas.corroborable, color: COLOR.azul },
                          { texto: "Couldn't verify", valor: d.lineas.no_verificable, color: COLOR.neutro },
                          { texto: "Contradicted", valor: d.lineas.contradicha, color: COLOR.grave },
                        ]}
                      />
                    </div>
                  </div>
                  <Leyenda
                    partes={ESTADOS_CELDA.map((e) => ({
                      texto: NOMBRE_CELDA[e],
                      color: COLOR_CELDA[e],
                      valor: e === "sin_comprobar" ? undefined : d.lineas[e],
                    }))}
                  />
                  <MatrizLineas
                    filas={d.mapa.slice(0, FILAS_MAPA).map(({ f, celdas }) => ({
                      id: `${f.p.id}-${f.c.id}`,
                      nombre: f.c.nombre,
                      trabajo: f.p.titulo,
                      href: `/positions/${f.p.id}/candidates/${f.c.id}`,
                      celdas,
                      fin: <ChipVeredicto veredicto={f.c.resultado?.veredicto ?? null} />,
                    }))}
                  />
                  {d.mapa.length > FILAS_MAPA && (
                    <Link href="/candidates" className="self-start text-[13px] font-semibold text-blue-800 hover:text-blue-950">
                      {d.mapa.length - FILAS_MAPA} more candidates
                    </Link>
                  )}
                </div>
              </Panel>

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <Panel id="embudo" titulo="From CV to reference" subtitulo="How many candidates reach each step">
                  <Embudo pasos={d.embudo} />
                </Panel>
                <Panel id="veredictos" titulo="Verdicts by job" subtitulo="What the check said about each job's candidates">
                  <FilasApiladas
                    unidad={["candidate", "candidates"]}
                    partes={PARTES_VEREDICTO}
                    filas={d.veredictos.map(({ p, n }) => ({
                      id: p.id,
                      texto: p.titulo,
                      href: `/positions/${p.id}`,
                      valores: [n.Consistente, n.Revisar, n["Alto riesgo"], n.sin],
                    }))}
                  />
                  <Leyenda
                    partes={PARTES_VEREDICTO.map((x, i) => ({
                      ...x,
                      valor: d.veredictos.reduce((a, { n }) => a + [n.Consistente, n.Revisar, n["Alto riesgo"], n.sin][i], 0),
                    }))}
                  />
                </Panel>
              </div>

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <Panel id="hallazgos" titulo="What the checks found" subtitulo="Warnings and alerts across every CV, most frequent first">
                  {d.hallazgos.length ? (
                    <BarrasOrdenadas
                      color={COLOR.azulOscuro}
                      barras={d.hallazgos.map((h) => ({ texto: h.texto, valor: h.valor, nota: h.alertas ? `${h.alertas} serious` : undefined }))}
                    />
                  ) : (
                    <p className="text-sm text-zinc-500">No warnings so far. Every line checked matches the records.</p>
                  )}
                </Panel>
                <Panel id="requisitos" titulo="Requirements by job" subtitulo="Each requirement in each checked CV, by how well the network backs it">
                  {d.requisitos.length ? (
                    <>
                      <FilasApiladas
                        unidad={["check", "checks"]}
                        partes={PARTES_REQUISITO}
                        filas={d.requisitos.map(({ p, n }) => ({
                          id: p.id,
                          texto: p.titulo,
                          href: `/positions/${p.id}`,
                          valores: [n.confirmado, n.por_confirmar, n.en_duda, n.sin_respaldo],
                        }))}
                      />
                      <Leyenda
                        partes={PARTES_REQUISITO.map((x, i) => ({
                          ...x,
                          valor: d.requisitos.reduce((a, { n }) => a + [n.confirmado, n.por_confirmar, n.en_duda, n.sin_respaldo][i], 0),
                        }))}
                      />
                    </>
                  ) : (
                    <p className="text-sm text-zinc-500">Once a job has requirements and checked CVs, they show up here.</p>
                  )}
                </Panel>
              </div>
            </div>

            <aside className="flex flex-col gap-6" aria-label="Needs you and activity">
              <Panel id="alertas" titulo="Needs you" cuenta={d.alertas.length} sinRelleno>
                {d.alertas.length ? (
                  <ul className="flex flex-col">
                    {d.alertas.slice(0, 7).map((a) => (
                      <FilaAlerta key={a.id} a={a} />
                    ))}
                  </ul>
                ) : (
                  <p className="px-5 pb-5 text-sm text-zinc-500">Nothing needs you right now.</p>
                )}
              </Panel>

              <Panel id="alcance" titulo="Who can confirm" subtitulo="The closest person in the network for each checked CV">
                <BarraSegmentada etiqueta="Checked CVs by who can confirm them" alto={28} partes={d.alcance} />
                <ul className="flex flex-col gap-2">
                  {d.alcance.map((p) => (
                    <li key={p.texto} className="flex items-center gap-2.5 text-[13px] text-zinc-600">
                      <span aria-hidden className="h-2 w-2 shrink-0 rounded-[2px]" style={{ background: p.color }} />
                      <span className="flex-1">{p.texto}</span>
                      <span className="font-semibold tabular-nums text-zinc-900">{p.valor}</span>
                    </li>
                  ))}
                </ul>
              </Panel>

              <Panel id="actividad" titulo="Activity">
                {d.avisos.length ? (
                  <ol className="relative flex flex-col gap-4 before:absolute before:bottom-2 before:left-[5px] before:top-2 before:w-px before:bg-stone-200">
                    {d.avisos.map((n) => (
                      <FilaAviso key={n.id} n={n} />
                    ))}
                  </ol>
                ) : (
                  <p className="text-sm text-zinc-500">No activity yet.</p>
                )}
              </Panel>
            </aside>
          </div>
        </>
      )}
    </main>
  );
}

function Panel({
  id,
  titulo,
  subtitulo,
  accion,
  cuenta,
  sinRelleno,
  children,
}: {
  id: string;
  titulo: string;
  subtitulo?: string;
  accion?: ReactNode;
  cuenta?: number;
  sinRelleno?: boolean;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className={`${panel} flex flex-col ${sinRelleno ? "" : "gap-5 p-5"}`}>
      <div className={`flex items-start justify-between gap-4 ${sinRelleno ? "px-5 pb-2 pt-5" : ""}`}>
        <div className="flex flex-col gap-0.5">
          <h2 id={id} className="flex items-center gap-2 text-[15px] font-semibold">
            {titulo}
            {cuenta ? <span className="rounded-full bg-red-50 px-1.5 py-px text-xs font-semibold tabular-nums text-red-700">{cuenta}</span> : null}
          </h2>
          {subtitulo && <p className="text-[13px] text-zinc-500">{subtitulo}</p>}
        </div>
        {accion}
      </div>
      {children}
    </section>
  );
}

function Cifra({
  titulo,
  valor,
  de,
  nota,
  rojo,
  medidor,
  href,
}: {
  titulo: string;
  valor: number;
  de?: number;
  nota?: string;
  rojo?: boolean;
  medidor?: string;
  href?: string;
}) {
  const contenido: ReactNode = (
    <>
      <span className="text-[13px] text-zinc-500">{titulo}</span>
      <span className="flex items-baseline gap-1.5">
        <span className="text-[30px] font-semibold leading-none tracking-tight tabular-nums">{valor}</span>
        {de !== undefined && <span className="text-sm text-zinc-500 tabular-nums">/ {de}</span>}
      </span>
      {medidor && de !== undefined ? (
        <Medidor valor={valor} de={de} color={medidor} />
      ) : (
        <span className={`text-[13px] ${rojo ? "font-semibold text-red-700" : "text-zinc-500"}`}>{nota}</span>
      )}
      {medidor && nota && <span className="text-[13px] text-zinc-500">{nota}</span>}
    </>
  );
  const clase =
    "flex flex-col gap-2.5 px-5 py-5 [&:nth-child(n+3)]:border-t [&:nth-child(even)]:border-l border-stone-100 lg:[&:nth-child(n+2)]:border-l lg:[&:nth-child(n+3)]:border-t-0";
  return href ? (
    <Link href={href} className={`${clase} transition-colors duration-150 hover:bg-stone-50 first:rounded-l-xl last:rounded-r-xl`}>
      {contenido}
    </Link>
  ) : (
    <div className={clase}>{contenido}</div>
  );
}

const ICONO_ALERTA: Record<Alerta["tono"], { clase: string; d: string }> = {
  rojo: { clase: "bg-red-50 text-red-700", d: "M8 2.5 14 13H2zM8 6.5v3M8 11.2v.1" },
  ambar: { clase: "bg-amber-50 text-amber-700", d: "M8 2.5a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11zM8 5v3.2l2 1.3" },
  gris: { clase: "bg-stone-100 text-zinc-600", d: "M8 2.5a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11zM8 7.2V11M8 5v.1" },
};

function FilaAlerta({ a }: { a: Alerta }) {
  const i = ICONO_ALERTA[a.tono];
  return (
    <li className="border-t border-stone-100">
      <Link href={a.href} className="group flex items-start gap-3 px-5 py-3 transition-colors duration-150 hover:bg-stone-50 last:rounded-b-xl">
        <span aria-hidden className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${i.clase}`}>
          <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <path d={i.d} />
          </svg>
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-sm font-semibold leading-snug">{a.titulo}</span>
          <span className="line-clamp-2 text-[13px] leading-snug text-zinc-500">{a.detalle}</span>
          <span className="mt-1 text-xs font-semibold text-blue-800 group-hover:text-blue-950">{a.accion}</span>
        </span>
      </Link>
    </li>
  );
}

const PUNTO_AVISO: Record<Notificacion["tipo"], string> = {
  trabajo: "bg-zinc-400",
  candidato: "bg-zinc-900",
  comprobado: "bg-[#0aac23]",
  mensaje: "bg-[#2370cd]",
  respuesta: "bg-[#2370cd]",
};

function FilaAviso({ n }: { n: Notificacion }) {
  return (
    <li className="relative flex gap-3 pl-0">
      <span aria-hidden className={`relative mt-1.5 h-[11px] w-[11px] shrink-0 rounded-full ring-[3px] ring-white ${PUNTO_AVISO[n.tipo]}`} />
      <span className="flex min-w-0 flex-col">
        <Link href={n.href} className="text-[13px] leading-snug text-zinc-800 hover:text-blue-800">
          {n.texto}
        </Link>
        <time dateTime={n.en} className="text-xs text-zinc-500">
          {cuando(n.en)}
        </time>
      </span>
    </li>
  );
}

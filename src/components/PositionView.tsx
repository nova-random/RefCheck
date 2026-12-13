"use client";
// One position: master-detail triage workspace (prioritized applicant queue on the left, instant
// requirements fit, findings & decision inspector on the right), plus an optional comparison table
// view and a clean drawer/panel for position requirements.
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { DecisionBadge, DecisionControl } from "@/components/DecisionControl";
import {
  Aviso,
  btn1,
  btn2,
  Cargando,
  ChipVeredicto,
  Estado,
  Etiqueta,
  campo,
  Avatar,
  Cajon,
  enlace,
  filaTabla,
  FiltroChip,
  Marca,
  Miga,
  num,
  pagina,
  Pestanas,
  Spinner,
  tabla,
  tarjeta,
  td,
  th,
  tSeccion,
  tTitulo,
  type Tono,
} from "@/components/ui";
import { EnCursoFila, faseDe } from "@/components/fc/FlujoVerificacion";
import { api, usePosicion } from "@/lib/client";
import { useDecisions } from "@/lib/decisions";
import { dondePublicada, type CandidatoPos, type Posicion, type Requisito } from "@/lib/positions";
import { prioridad, type EstadoRequisito, type Prioridad } from "@/lib/priority";
import type { Antecedentes } from "@/lib/types";

const ORDEN: Record<Prioridad["nivel"], number> = { alta: 0, sin_comprobar: 1, media: 2, baja: 3 };

type EstadoFila = "alto" | "revisar" | "consistente" | "sin_comprobar";
type Referencias = "sin" | "esperando" | "respondidas";

const FILTROS: { id: EstadoFila | "todos"; texto: string }[] = [
  { id: "todos", texto: "All" },
  { id: "alto", texto: "High risk" },
  { id: "revisar", texto: "Needs review" },
  { id: "consistente", texto: "Clear" },
  { id: "sin_comprobar", texto: "Not checked" },
];

const REQ_TONO: Record<EstadoRequisito, { tono: Tono; label: string }> = {
  confirmado: { tono: "ok", label: "Confirmed" },
  por_confirmar: { tono: "pendiente", label: "Ask referee" },
  en_duda: { tono: "revisar", label: "In doubt" },
  sin_respaldo: { tono: "riesgo", label: "Not on CV" },
};

function referenciasDe(c: CandidatoPos): Referencias {
  const cts = (c.referentes ?? []).filter((ct) => ct.estado !== "borrador");
  return cts.some((ct) => ct.estado === "respondido") ? "respondidas" : cts.length ? "esperando" : "sin";
}

function estadoDe(c: CandidatoPos): EstadoFila {
  if (c.estado !== "listo" || !c.resultado) return "sin_comprobar";
  return c.resultado.veredicto === "Alto riesgo" ? "alto" : c.resultado.veredicto === "Revisar" ? "revisar" : "consistente";
}

export function VistaPosicion() {
  const { id } = useParams<{ id: string }>();
  const { posicion, setPosicion, error, ponerCandidato } = usePosicion(id);
  const { getDecision, setDecision } = useDecisions();

  const filas = useMemo(() => {
    if (!posicion) return [];
    return posicion.candidatos
      .map((c) => ({ c, pr: prioridad(c, posicion.requisitos) }))
      .sort((a, b) => ORDEN[a.pr.nivel] - ORDEN[b.pr.nivel] || b.pr.puntos - a.pr.puntos);
  }, [posicion]);

  const [comprobandoTodos, setComprobandoTodos] = useState(false);
  const [filtro, setFiltro] = useState<EstadoFila | "todos">("todos");
  const [q, setQ] = useState("");
  const [ciudad, setCiudad] = useState("");
  const [refs, setRefs] = useState<"" | Referencias>("");
  const [orden, setOrden] = useState<"riesgo" | "nombre" | "recientes">("riesgo");
  const [vista, setVista] = useState<"triage" | "matrix">("triage");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showReqs, setShowReqs] = useState(false);

  if (error)
    return (
      <main className="mx-auto flex w-full max-w-6xl flex-col items-start gap-3 px-6 pt-8">
        <Aviso>{error}</Aviso>
        <Link href="/positions" className={enlace}>
          Back to jobs
        </Link>
      </main>
    );
  if (!posicion) return <Cargando />;

  const pendientes = posicion.candidatos.filter((c) => c.estado === "pendiente" || c.estado === "error");

  async function comprobar(c: CandidatoPos, texto?: string) {
    ponerCandidato({ ...c, estado: "comprobando", error: null });
    const body = new FormData();
    if (texto) body.append("texto", texto);
    try {
      const d = await api<{ candidato: CandidatoPos }>(`/api/positions/${id}/candidates/${c.id}/check`, { method: "POST", body });
      ponerCandidato(d.candidato);
    } catch (e) {
      ponerCandidato({ ...c, estado: "error", error: (e as Error).message });
    }
  }

  async function comprobarPendientes() {
    setComprobandoTodos(true);
    await Promise.all(pendientes.filter((c) => c.estado === "pendiente").map((c) => comprobar(c)));
    setComprobandoTodos(false);
  }

  const sub = [
    posicion.departamento,
    posicion.ubicacion,
    dondePublicada(posicion) ? `posted on ${dondePublicada(posicion)}` : null,
    `${posicion.candidatos.length} ${posicion.candidatos.length === 1 ? "applicant" : "applicants"}`,
    pendientes.length ? `${pendientes.length} not checked` : null,
  ].filter(Boolean);

  const cuenta = (e: EstadoFila) => filas.filter((f) => estadoDe(f.c) === e).length;
  const activo = filtro !== "todos" && cuenta(filtro) === 0 ? "todos" : filtro;
  const ciudades = [...new Set(filas.map((f) => f.c.ciudad).filter((x): x is string => !!x))].sort();
  const texto = q.trim().toLowerCase();
  const visibles = filas
    .filter((f) => activo === "todos" || estadoDe(f.c) === activo)
    .filter((f) => !ciudad || f.c.ciudad === ciudad)
    .filter((f) => !refs || referenciasDe(f.c) === refs)
    .filter((f) => !texto || `${f.c.nombre} ${f.c.titular ?? ""}`.toLowerCase().includes(texto));
  if (orden === "nombre") visibles.sort((a, b) => a.c.nombre.localeCompare(b.c.nombre));
  if (orden === "recientes") visibles.sort((a, b) => (b.c.creado ?? "").localeCompare(a.c.creado ?? ""));
  const filtrando = activo !== "todos" || !!ciudad || !!refs || !!texto;

  const abierto = filas.find((f) => f.c.id === selectedId) ?? null;

  return (
    <main className={`${pagina} gap-5`}>
      <header className="flex flex-col gap-1">
        <Miga pasos={[{ href: "/positions", texto: "Jobs" }, { texto: posicion.titulo }]} />
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div className="flex min-w-64 flex-1 flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 className={tTitulo}>{posicion.titulo}</h1>
            <p className="text-[14px] text-muted">{sub.slice(0, 3).join(" · ")}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => setShowReqs((v) => !v)} aria-expanded={showReqs} className={`${btn2} ${showReqs ? "bg-side" : ""}`}>
              Requirements
              <span className="font-medium tabular-nums text-muted">{posicion.requisitos.length}</span>
            </button>
            {pendientes.some((c) => c.estado === "pendiente") && (
              <button onClick={comprobarPendientes} disabled={comprobandoTodos} className={btn2}>
                {comprobandoTodos && <Spinner />} Check {pendientes.filter((c) => c.estado === "pendiente").length} pending
              </button>
            )}
            <Link href={`/positions/${id}/add`} className={btn1}>
              <span aria-hidden className="text-[15px] leading-none">+</span> Add candidates
            </Link>
          </div>
        </div>
      </header>

      {showReqs && <Requisitos posicion={posicion} onCambio={setPosicion} onClose={() => setShowReqs(false)} />}

      {filas.length === 0 ? (
        <div className={`${tarjeta} flex flex-col items-start gap-3 p-8`}>
          <p className={tSeccion}>No candidates yet</p>
          <p className="max-w-md text-sm leading-relaxed text-muted">
            Upload their CVs as PDFs or bring them in from your ATS. Each one is checked as it arrives and ordered by what this job asks for.
          </p>
          <Link href={`/positions/${id}/add`} className={btn1}>
            Add candidates
          </Link>
        </div>
      ) : (
        <>
          <Pestanas
            etiqueta="Filter by verification status"
            valor={activo}
            onCambio={setFiltro}
            opciones={FILTROS.filter((f) => f.id === "todos" || cuenta(f.id) > 0).map((f) => ({ id: f.id, texto: f.texto, n: f.id === "todos" ? filas.length : cuenta(f.id) }))}
          />

          <form role="search" onSubmit={(e) => e.preventDefault()} className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Filter by name or role"
              aria-label="Filter applicants by name or role"
              className={`${campo} min-h-7! w-full! rounded-full! px-3! text-[13px]! sm:w-56!`}
            />
            {ciudades.length > 1 && <FiltroChip etiqueta="Location" valor={ciudad} onCambio={setCiudad} opciones={ciudades.map((x) => ({ id: x, texto: x }))} />}
            <FiltroChip
              etiqueta="References"
              valor={refs}
              onCambio={(v) => setRefs(v as "" | Referencias)}
              opciones={[
                { id: "sin", texto: "Not asked" },
                { id: "esperando", texto: "Waiting" },
                { id: "respondidas", texto: "Answered" },
              ]}
            />
            {filtrando && (
              <button
                type="button"
                onClick={() => {
                  setFiltro("todos");
                  setCiudad("");
                  setRefs("");
                  setQ("");
                }}
                className="px-1 text-[13px] font-semibold text-accent hover:text-accent-hover"
              >
                Clear filters
              </button>
            )}
            <div className="ml-auto flex items-center gap-2">
              <select value={orden} onChange={(e) => setOrden(e.target.value as typeof orden)} aria-label="Sort" className={`${campo} min-h-7! w-auto! py-0! pl-2.5! pr-7! text-[13px]!`}>
                <option value="riesgo">Riskiest first</option>
                <option value="nombre">Name A to Z</option>
                <option value="recientes">Most recent</option>
              </select>
              <div role="group" aria-label="View" className="inline-flex rounded-control bg-none-tint p-0.5 text-[12.5px]">
                {(
                  [
                    ["triage", "List"],
                    ["matrix", "Compare"],
                  ] as const
                ).map(([v, t]) => (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={vista === v}
                    onClick={() => setVista(v)}
                    className={`rounded-[4px] px-2.5 py-0.5 font-semibold transition-colors duration-[120ms] ${vista === v ? "bg-surface text-ink shadow-btn" : "text-muted hover:text-ink"}`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
          </form>

          {vista === "triage" ? (
            visibles.length === 0 ? (
              <p className="py-14 text-center text-[14px] text-muted">No applicants match these filters.</p>
            ) : (
              <>
                <div className={`${tarjeta} overflow-x-auto px-6 py-1`}>
                  <table className={`${tabla} min-w-[760px]`}>
                    <thead>
                      <tr>
                        <th scope="col" className={th}>Applicant</th>
                        <th scope="col" className={th}>Current role</th>
                        <th scope="col" className={`${th} text-right`}>Score</th>
                        <th scope="col" className={th}>CV stages</th>
                        <th scope="col" className={th}>Next step</th>
                        <th scope="col" className={th}>
                          <span className="sr-only">Action</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibles.map(({ c, pr }) => (
                        <FilaTriage key={c.id} posId={id} c={c} pr={pr} selected={abierto?.c.id === c.id} decision={getDecision(id, c.id)} onSelect={() => setSelectedId(c.id)} onComprobar={(t) => comprobar(c, t)} />
                      ))}
                    </tbody>
                  </table>
                </div>
                {visibles.length !== filas.length && (
                  <p className="text-[13px] text-muted">
                    {visibles.length} of {filas.length} shown
                  </p>
                )}
                {abierto && (
                  <Cajon titulo={`Applicant for ${posicion.titulo}`} onCerrar={() => setSelectedId(null)}>
                    <InspectorCandidato
                      posId={id}
                      c={abierto.c}
                      pr={abierto.pr}
                      decision={getDecision(id, abierto.c.id)}
                      onDecision={(next) => setDecision(id, abierto.c.id, next)}
                      onComprobar={(t) => comprobar(abierto.c, t)}
                    />
                  </Cajon>
                )}
              </>
            )
          ) : (
            <div className={`${tarjeta} overflow-x-auto px-6 py-1`}>
              <table className={`${tabla} min-w-[860px]`}>
                <thead>
                  <tr>
                    <th className={th}>Applicant</th>
                    <th className={th}>Verdict</th>
                    <th className={th}>CV stages</th>
                    <th className={th}>Education</th>
                    <th className={th}>Certifications</th>
                    <th className={th}>Languages</th>
                    <th className={th}>Public record</th>
                    <th className={th}>Decision</th>
                  </tr>
                </thead>
                <tbody>
                  {visibles.map(({ c }) => (
                    <tr key={c.id} className={filaTabla}>
                      <td className={td}>
                        <Link href={`/positions/${id}/candidates/${c.id}`} className="text-[14px] font-semibold text-ink hover:text-accent">
                          {c.nombre}
                        </Link>
                        {c.ciudad && <p className="text-[12.5px] text-muted">{c.ciudad}</p>}
                      </td>
                      <td className={td}>
                        <ChipVeredicto veredicto={c.resultado?.veredicto ?? null} />
                      </td>
                      <td className={td}>
                        <Experiencia c={c} />
                      </td>
                      <td className={td}>{c.antecedentes ? <Estudios a={c.antecedentes} /> : <Vacio />}</td>
                      <td className={td}>{c.antecedentes ? <Certificaciones a={c.antecedentes} /> : <Vacio />}</td>
                      <td className={td}>{c.antecedentes ? <Idiomas a={c.antecedentes} /> : <Vacio />}</td>
                      <td className={td}>{c.antecedentes ? <Publico a={c.antecedentes} /> : <Vacio />}</td>
                      <td className={td}>
                        <DecisionBadge decision={getDecision(id, c.id)} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </main>
  );
}


function FilaTriage({
  posId,
  c,
  pr,
  selected,
  decision,
  onSelect,
  onComprobar,
}: {
  posId: string;
  c: CandidatoPos;
  pr: Prioridad;
  selected: boolean;
  decision: ReturnType<ReturnType<typeof useDecisions>["getDecision"]>;
  onSelect: () => void;
  onComprobar: (texto?: string) => void;
}) {
  const [pegar, setPegar] = useState(false);
  const etapas = c.resultado?.etapas ?? [];
  const ok = etapas.filter((e) => e.estado === "confirmada").length;
  const v = c.resultado?.veredicto;
  // A check still running (the agent, the referees' emails, referees yet to answer): the row says so, so its
  // verdict reads as provisional rather than finished.
  const fase = c.estado === "listo" ? faseDe(c) : null;
  return (
    <>
      <tr className={`${filaTabla} cursor-pointer ${selected ? "bg-side" : ""}`} onClick={onSelect}>
        <th scope="row" className={`${td} whitespace-nowrap font-normal`}>
          <span className="flex items-center gap-2">
            {/* The name goes straight to the full report; the rest of the row opens the summary beside the table. */}
            {c.resultado ? (
              <Link href={`/positions/${posId}/candidates/${c.id}`} onClick={(e) => e.stopPropagation()} className="font-semibold text-ink hover:text-accent">
                {c.nombre}
              </Link>
            ) : (
              <button type="button" onClick={onSelect} className="font-semibold text-ink">
                {c.nombre}
              </button>
            )}
            {c.estado === "comprobando" ? (
              <span className="inline-flex items-center gap-1.5 text-[13px] text-muted">
                <Spinner /> Checking
              </span>
            ) : (
              <ChipVeredicto veredicto={v ?? null} />
            )}
            <DecisionBadge decision={decision} />
          </span>
        </th>
        <td className={`${td} max-w-[14rem] truncate text-muted`}>{[c.titular, c.ciudad].filter(Boolean).join(" · ") || "–"}</td>
        <td className={`${td} text-right tabular-nums`}>{c.resultado ? c.resultado.puntuacion : <span className="text-muted">–</span>}</td>
        <td className={`${td} whitespace-nowrap tabular-nums text-muted`}>{etapas.length ? `${ok} of ${etapas.length} confirmed` : "–"}</td>
        <td className={`${td} max-w-[18rem] text-muted`}>
          {fase ? (
            <EnCursoFila fase={fase} />
          ) : (
            <span className="line-clamp-1" title={pr.siguiente}>
              {c.estado === "error" ? <span className="text-risk">{c.error}</span> : pr.siguiente}
            </span>
          )}
        </td>
        <td className={`${td} w-px whitespace-nowrap text-right`} onClick={(e) => e.stopPropagation()}>
          {c.estado === "pendiente" ? (
            <button type="button" onClick={() => onComprobar()} className={`${btn2} min-h-7!`}>
              Check CV
            </button>
          ) : c.estado === "error" ? (
            <button type="button" onClick={() => setPegar((x) => !x)} aria-expanded={pegar} className={`${btn2} min-h-7!`}>
              Paste text
            </button>
          ) : (
            <span aria-hidden className="text-muted group-hover:text-ink">
              →
            </span>
          )}
        </td>
      </tr>
      {pegar && (
        <tr>
          <td colSpan={6} className="border-b border-rule bg-side px-4 py-3">
            <PegarTexto
              onEnviar={(t) => {
                setPegar(false);
                onComprobar(t);
              }}
            />
          </td>
        </tr>
      )}
    </>
  );
}

function InspectorCandidato({
  posId,
  c,
  pr,
  decision,
  onDecision,
  onComprobar,
}: {
  posId: string;
  c: CandidatoPos;
  pr: Prioridad;
  decision: ReturnType<ReturnType<typeof useDecisions>["getDecision"]>;
  onDecision: (next: ReturnType<ReturnType<typeof useDecisions>["getDecision"]>) => void;
  onComprobar: (texto?: string) => void;
}) {
  const res = c.resultado;
  const alerts = (res?.hallazgos ?? []).filter((h) => h.nivel === "alerta" || h.nivel === "aviso").slice(0, 4);
  const cts = (c.referentes ?? []).filter((ct) => ct.estado !== "borrador");
  const replied = cts.filter((ct) => ct.estado === "respondido").length;

  const seccion = "text-[13px] font-semibold text-muted";

  return (
    <div className="flex flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 px-6 pb-5 pt-6">
        <Avatar nombre={c.nombre} lado={44} />
        <div className="min-w-0 flex-1 leading-snug">
          <h2 className="truncate text-[20px] font-bold tracking-[-0.02em] text-ink">{c.nombre}</h2>
          {c.titular && <p className="truncate text-[13.5px] text-muted">{[c.titular, c.ciudad].filter(Boolean).join(" · ")}</p>}
        </div>
        {res && (
          <div className="flex flex-col items-end gap-0.5">
            <ChipVeredicto veredicto={res.veredicto} />
            <span className={`${num} text-[12.5px] text-muted`} title="How much of the CV the records back up, out of 100">
              Score {res.puntuacion} of 100
            </span>
          </div>
        )}
      </div>

      {!res ? (
        <div className="flex flex-col items-start gap-3 border-t border-rule px-6 py-5">
          <p className="text-[14.5px] font-semibold">{c.estado === "error" ? "The check failed" : "This CV hasn't been checked yet"}</p>
          <p className="text-[13.5px] leading-relaxed text-muted">{c.error ?? "The check compares every stage of the CV with the records and finds who can confirm it."}</p>
          {c.estado !== "comprobando" && (
            <button type="button" onClick={() => onComprobar()} className={btn1}>
              Check CV
            </button>
          )}
        </div>
      ) : (
        <>
          {pr.nivel !== "baja" && (
            <p className="mx-6 mb-5 rounded-control bg-accent-tint px-3.5 py-3 text-[13.5px] leading-snug text-ink">
              <span className="font-semibold">Next step.</span> {pr.siguiente}
            </p>
          )}

          <div className="flex flex-col gap-2.5 border-t border-rule px-6 py-5">
            <h3 className={seccion}>What doesn&apos;t add up</h3>
            {alerts.length > 0 ? (
              <ul className="flex flex-col gap-3">
                {alerts.map((h, i) => (
                  <li key={i} className="flex items-start gap-2.5">
                    <Marca tono={h.nivel === "alerta" ? "riesgo" : "revisar"} className="mt-[7px] h-2 w-2" />
                    <div className="min-w-0 flex-1 leading-snug">
                      <p className="text-[14px] font-semibold text-ink">{h.titulo}</p>
                      {h.detalle && <p className="text-[13px] text-muted">{h.detalle}</p>}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="flex items-center gap-2 text-[14px] text-ok">
                <Marca tono="ok" /> Every checked stage matches the records.
              </p>
            )}
          </div>

          {pr.coberturas.length > 0 && (
            <div className="flex flex-col gap-2.5 border-t border-rule px-6 py-5">
              <h3 className={seccion}>What the job asks for</h3>
              <ul className="flex flex-col gap-3">
                {pr.coberturas.map((cob) => {
                  const st = REQ_TONO[cob.estado];
                  return (
                    <li key={cob.requisito.id} className="flex items-start justify-between gap-4">
                      <div className="min-w-0 flex-1 leading-snug">
                        <p className="text-[14px] font-semibold text-ink">
                          {cob.requisito.texto}
                          {!cob.requisito.critico && <span className="ml-1.5 font-normal text-muted">nice to have</span>}
                        </p>
                        <p className="text-[13px] text-muted">{cob.motivo}</p>
                      </div>
                      <Estado tono={st.tono}>{st.label}</Estado>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {c.antecedentes && (
            <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-t border-rule px-6 py-5">
              {(
                [
                  ["Education", <Estudios key="e" a={c.antecedentes} />],
                  ["Certifications", <Certificaciones key="c" a={c.antecedentes} />],
                  ["Languages", <Idiomas key="i" a={c.antecedentes} />],
                  ["Public record", <Publico key="p" a={c.antecedentes} />],
                ] as const
              ).map(([t, v]) => (
                <div key={t} className="flex flex-col gap-1">
                  <dt className={seccion}>{t}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          )}

          <p className="border-t border-rule px-6 py-4 text-[13.5px] text-muted">
            <span className="font-semibold text-ink">
              {replied > 0
                ? `${replied} ${replied === 1 ? "referee has" : "referees have"} answered`
                : cts.length > 0
                  ? `${cts.length} ${cts.length === 1 ? "referee" : "referees"} invited`
                  : `${res.referentes.length} former ${res.referentes.length === 1 ? "colleague" : "colleagues"}`}
            </span>{" "}
            {replied > 0 ? "" : cts.length > 0 ? "and waiting for an answer" : "in the network can confirm parts of this CV"}
          </p>
        </>
      )}

      <div className="sticky bottom-0 mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-rule bg-surface px-6 py-3.5">
        <DecisionControl compact decision={decision} onChange={onDecision} />
        {res && (
          <Link href={`/positions/${posId}/candidates/${c.id}`} className={btn1}>
            Open full report
          </Link>
        )}
      </div>
    </div>
  );
}

type TonoMarca = Tono;
function MarcaEstado({ tono, children }: { tono: TonoMarca; children: React.ReactNode }) {
  return <Estado tono={tono}>{children}</Estado>;
}

const Vacio = ({ texto = "Not stated" }: { texto?: string }) => <span className="text-[13.5px] text-muted">{texto}</span>;

function Estudios({ a }: { a: Antecedentes }) {
  const e = a.estudios;
  if (!e) return <Vacio />;
  const m = { acreditado: ["ok", "On record"], declarado: ["ninguno", "Self-reported"], no_coincide: ["riesgo", "Doesn't match"] } as const;
  return (
    <div className="flex flex-col gap-0.5" title={e.detalle}>
      <span className="line-clamp-2 text-[13.5px] text-ink">{e.titulo}</span>
      <MarcaEstado tono={m[e.estado][0]}>{m[e.estado][1]}</MarcaEstado>
    </div>
  );
}

function Certificaciones({ a }: { a: Antecedentes }) {
  const cs = a.certificaciones;
  if (!cs.length) return <Vacio />;
  const malas = cs.filter((x) => x.estado === "no_encontrada").length;
  const caducadas = cs.filter((x) => x.estado === "caducada").length;
  return (
    <div className="flex flex-col gap-0.5" title={cs.map((x) => `${x.nombre}: ${x.detalle}`).join("\n")}>
      <span className="line-clamp-2 text-[13.5px] text-ink">
        {cs[0].nombre}
        {cs.length > 1 && <span className="text-muted"> +{cs.length - 1}</span>}
      </span>
      {malas ? (
        <MarcaEstado tono="revisar">{`${malas} not found`}</MarcaEstado>
      ) : caducadas ? (
        <MarcaEstado tono="revisar">{`${caducadas} expired`}</MarcaEstado>
      ) : (
        <MarcaEstado tono="ok">Valid</MarcaEstado>
      )}
    </div>
  );
}

const ESPANOL = new Set(["espanol", "castellano", "spanish"]);
function normalizarIdioma(s: string) {
  return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

function Idiomas({ a }: { a: Antecedentes }) {
  const otros = a.idiomas.filter((i) => !ESPANOL.has(normalizarIdioma(i.idioma)));
  if (!otros.length) return <Vacio />;
  const dudas = otros.filter((i) => i.estado === "en_duda");
  return (
    <div className="flex flex-col gap-0.5" title={dudas.map((i) => i.detalle).join("\n") || undefined}>
      <span className="text-[13.5px] text-ink">{otros.map((i) => (i.nivel ? `${i.idioma} ${i.nivel}` : i.idioma)).join(", ")}</span>
      {dudas.length ? <MarcaEstado tono="revisar">{dudas.map((i) => i.idioma).join(", ")} in doubt</MarcaEstado> : <MarcaEstado tono="ninguno">Self-reported</MarcaEstado>}
    </div>
  );
}

const TIPO_PUBLICO = { articulo: "Article", concurso: "Public contract", charla: "Talk", registro: "Professional register" } as const;
function Publico({ a }: { a: Antecedentes }) {
  const ps = a.publico;
  if (!ps.length) return <Vacio texto="Nothing found" />;
  const tipos = [...new Set(ps.map((p) => TIPO_PUBLICO[p.tipo]))];
  return (
    <div className="flex flex-col gap-0.5" title={ps.map((p) => `${p.anio} · ${p.titulo} (${p.fuente})`).join("\n")}>
      <span className="text-[13.5px] text-ink">{ps.length === 1 ? "1 result" : `${ps.length} results`}</span>
      <span className="text-[13px] text-muted">{tipos.join(" · ")}</span>
    </div>
  );
}

function Experiencia({ c }: { c: CandidatoPos }) {
  const etapas = c.resultado?.etapas;
  if (!etapas?.length) return <Vacio />;
  const ok = etapas.filter((e) => e.estado === "confirmada").length;
  const mal = etapas.filter((e) => e.estado === "contradicha").length;
  return (
    <div className="flex flex-col gap-1" title={`${ok} of ${etapas.length} stages confirmed by the network`}>
      <span className={`${num} text-[13px]`}>
        <span className="font-semibold">{ok}</span>
        <span className="text-muted"> / {etapas.length} verified</span>
      </span>
      <span aria-hidden className="h-1 w-14 overflow-hidden rounded-full bg-rule">
        <span className="block h-full bg-ok" style={{ width: `${(ok / etapas.length) * 100}%` }} />
      </span>
      {mal > 0 && <MarcaEstado tono="riesgo">{mal === 1 ? "1 doesn't add up" : `${mal} don't add up`}</MarcaEstado>}
    </div>
  );
}

function PegarTexto({ onEnviar }: { onEnviar: (texto: string) => void }) {
  const [t, setT] = useState("");
  return (
    <div className="flex flex-col gap-2">
      <label className="text-sm font-semibold" htmlFor="pegar-cv">
        CV text
      </label>
      <textarea id="pegar-cv" value={t} onChange={(e) => setT(e.target.value)} rows={6} className={`${campo} text-[13px]`} />
      <button onClick={() => onEnviar(t)} disabled={!t.trim()} className={`${btn1} self-start`}>
        Check
      </button>
    </div>
  );
}

function Requisitos({ posicion, onCambio, onClose }: { posicion: Posicion; onCambio: (p: Posicion) => void; onClose: () => void }) {
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [texto, setTexto] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const leyendo = subiendo || posicion.requisitosEstado === "leyendo";

  async function guardar(requisitos: Requisito[]) {
    onCambio({ ...posicion, requisitos });
    try {
      const d = await api<{ posicion: Posicion }>(`/api/positions/${posicion.id}`, { method: "PATCH", json: { requisitos } });
      onCambio(d.posicion);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function leer(body: FormData) {
    setSubiendo(true);
    setError(null);
    try {
      const d = await api<{ posicion: Posicion }>(`/api/positions/${posicion.id}/requirements`, { method: "POST", body });
      onCambio(d.posicion);
      setTexto("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSubiendo(false);
    }
  }

  function subir(f: File | undefined) {
    if (!f) return;
    const body = new FormData();
    body.append("fichero", f);
    leer(body);
  }

  return (
    <section aria-labelledby="req" className={`${tarjeta} flex flex-col gap-4 p-5`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="req" className={tSeccion}>
            What this job asks for
          </h2>
          {posicion.documentos.length > 0 && <p className="text-[13px] text-muted">Read from {posicion.documentos.join(", ")}</p>}
        </div>
        <button type="button" onClick={onClose} className="rounded-control px-2.5 py-1 text-[13px] font-semibold text-muted hover:bg-none-tint hover:text-ink">
          Hide
        </button>
      </div>
      {posicion.enfoque && !leyendo && (
        <p className="rounded-control bg-none-tint px-3.5 py-3 text-[14px] leading-relaxed text-ink">{posicion.enfoque}</p>
      )}
      {leyendo && (
        <p className="inline-flex items-center gap-2 text-sm text-muted">
          <Spinner /> Reading…
        </p>
      )}
      {error && <Aviso>{error}</Aviso>}
      {posicion.requisitos.length === 0 && !leyendo ? (
        <p className="text-sm text-muted">No requirements yet. Write below what you&apos;re looking for.</p>
      ) : (
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {posicion.requisitos.map((r) => (
            <li key={r.id} className="flex items-start justify-between gap-2 rounded-control border border-rule px-3 py-2">
              <span className="flex min-w-0 flex-1 flex-col items-start gap-0.5">
                <button
                  onClick={() => guardar(posicion.requisitos.map((x) => (x.id === r.id ? { ...x, critico: !x.critico } : x)))}
                  title="Switch between must-have and nice-to-have"
                  className="text-[12px]"
                >
                  {r.critico ? <Etiqueta fuerte>Must-have</Etiqueta> : <Etiqueta>Nice-to-have</Etiqueta>}
                </button>
                <span className="text-[13.5px] font-medium text-ink">{r.texto}</span>
              </span>
              <button
                onClick={() => guardar(posicion.requisitos.filter((x) => x.id !== r.id))}
                aria-label={`Remove "${r.texto}"`}
                className="inline-flex h-8 w-8 items-center justify-center rounded-control text-muted hover:bg-surface hover:text-ink"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="flex flex-col gap-2 border-t border-rule pt-4"
        onSubmit={(e) => {
          e.preventDefault();
          const body = new FormData();
          body.append("texto", texto);
          body.append("nombre", "Your notes");
          leer(body);
        }}
      >
        <label htmlFor="notas-pos" className="text-[13px] font-semibold">
          Update from hiring notes or job description
        </label>
        <textarea
          id="notas-pos"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && texto.trim()) e.currentTarget.form?.requestSubmit();
          }}
          rows={3}
          disabled={leyendo}
          placeholder="A requirement, what the hiring manager told you, or a link to the posting"
          className={`${campo} min-h-0! bg-surface py-2 text-sm`}
        />
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={!texto.trim() || leyendo} className={btn1}>
            {leyendo && <Spinner />} Update from notes
          </button>
          <input
            ref={input}
            type="file"
            accept=".pdf,.txt,.md,application/pdf,text/plain"
            className="hidden"
            onChange={(e) => {
              subir(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <button type="button" onClick={() => input.current?.click()} disabled={leyendo} className={enlace}>
            Or upload a document
          </button>
        </div>
      </form>
    </section>
  );
}

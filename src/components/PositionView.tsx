"use client";
// One position: what it asks for (read from its documents) and its candidates in validation order.
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import {
  Aviso,
  btn1,
  btn2,
  Cargando,
  ChipVeredicto,
  Estado,
  Etiqueta,
  campo,
  enlace,
  MarcaSimulado,
  Miga,
  Spinner,
  tarjeta,
  type Tono,
} from "@/components/ui";
import { NOMBRE_VEREDICTO } from "@/components/ui";
import { api, usePosicion } from "@/lib/client";
import { candidatoSimulado, dondePublicada, posicionSimulada, type CandidatoPos, type Posicion, type Requisito } from "@/lib/positions";
import type { Antecedentes } from "@/lib/types";
import { prioridad, type Prioridad } from "@/lib/priority";

// Doubts on what matters first, then CVs still waiting for their check, then the rest.
const ORDEN: Record<Prioridad["nivel"], number> = { alta: 0, sin_comprobar: 1, media: 2, baja: 3 };

export function VistaPosicion() {
  const { id } = useParams<{ id: string }>();
  const { posicion, setPosicion, error, ponerCandidato } = usePosicion(id);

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
  // A filter left empty (say, the last unchecked CV got checked) falls back to everyone.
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

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-5 px-4 pb-14 pt-5 sm:px-6">
      <div className="flex flex-col gap-2.5">
        <Miga pasos={[{ href: "/positions", texto: "My jobs" }, { texto: posicion.titulo }]} />
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex min-w-72 flex-1 flex-col gap-1.5">
            <h1 className="flex flex-wrap items-center gap-3 text-3xl font-bold tracking-[-0.02em]">
              {posicion.titulo}
              {posicionSimulada(posicion) && <MarcaSimulado motivo={posicionSimulada(posicion)!} />}
            </h1>
            <p className="text-[15px] text-muted">{sub.join(" · ")}</p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            {pendientes.some((c) => c.estado === "pendiente") && (
              <button onClick={comprobarPendientes} disabled={comprobandoTodos} className={btn2}>
                {comprobandoTodos && <Spinner />} Check pending ({pendientes.filter((c) => c.estado === "pendiente").length})
              </button>
            )}
            <Link href={`/positions/${id}/add`} className={btn1}>
              <svg aria-hidden width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                <path d="M8 3v10M3 8h10" />
              </svg>
              Add candidates
            </Link>
          </div>
        </div>
      </div>

      {/* Candidates on the left, what the position asks for on the right (below them on smaller screens). */}
      <div className="flex flex-col gap-5">
        {filas.length === 0 ? (
          <div className={`${tarjeta} flex flex-col items-center gap-3 p-10 text-center`}>
            <p className="text-lg font-semibold">No candidates yet</p>
            <p className="max-w-md text-sm text-muted">
              Upload their CVs as PDFs or bring them in from your ATS, and they&apos;re checked automatically. We&apos;ll order them by this position&apos;s priorities.
            </p>
            <Link href={`/positions/${id}/add`} className={btn1}>
              Add candidates
            </Link>
          </div>
        ) : (
          <section aria-labelledby="cola" className="flex min-w-0 flex-col gap-3">
            <h2 id="cola" className="text-lg font-bold">
              Applicants
            </h2>

            <form role="search" onSubmit={(e) => e.preventDefault()} className="flex flex-wrap items-center gap-2">
              <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name" aria-label="Search applicants by name" className={`${desplegable} min-w-40 flex-1`} />
              <select value={activo} onChange={(e) => setFiltro(e.target.value as EstadoFila | "todos")} aria-label="Risk" className={desplegable}>
                {FILTROS.filter((f) => f.id === "todos" || cuenta(f.id) > 0).map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.id === "todos" ? "Any risk" : `${f.texto} (${cuenta(f.id)})`}
                  </option>
                ))}
              </select>
              {ciudades.length > 1 && (
                <select value={ciudad} onChange={(e) => setCiudad(e.target.value)} aria-label="Location" className={desplegable}>
                  <option value="">Any location</option>
                  {ciudades.map((x) => (
                    <option key={x} value={x}>
                      {x}
                    </option>
                  ))}
                </select>
              )}
              <select value={refs} onChange={(e) => setRefs(e.target.value as "" | Referencias)} aria-label="References" className={desplegable}>
                <option value="">Any references</option>
                <option value="sin">Referees not asked</option>
                <option value="esperando">Waiting for referees</option>
                <option value="respondidas">Referees answered</option>
              </select>
              <select value={orden} onChange={(e) => setOrden(e.target.value as typeof orden)} aria-label="Sort" className={desplegable}>
                <option value="riesgo">Riskiest first</option>
                <option value="nombre">Name A–Z</option>
                <option value="recientes">Most recent</option>
              </select>
            </form>
            <p aria-live="polite" className="flex items-center gap-3 text-[13px] text-muted">
              {visibles.length} of {filas.length} shown
              {filtrando && (
                <button
                  type="button"
                  onClick={() => {
                    setFiltro("todos");
                    setCiudad("");
                    setRefs("");
                    setQ("");
                  }}
                  className="font-semibold text-accent hover:underline"
                >
                  Clear filters
                </button>
              )}
            </p>

            <ul className={`${tarjeta} flex flex-col overflow-hidden`}>
              {visibles.map(({ c }) => (
                <FilaLimpia key={c.id} posId={id} c={c} onComprobar={(t) => comprobar(c, t)} />
              ))}
            </ul>
          </section>
        )}

        {/* What the job asks for stays folded: the applicants are what this page is about. */}
        <details className={`${tarjeta} group order-first`}>
          <summary className="flex min-h-14 list-none items-center justify-between gap-3 px-5 text-[15px] font-semibold [&::-webkit-details-marker]:hidden">
            <span>
              What this job asks for
              <span className="ml-2 font-normal text-muted">
                {posicion.requisitos.length} {posicion.requisitos.length === 1 ? "requirement" : "requirements"}
              </span>
            </span>
            <svg aria-hidden width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="text-muted transition-transform group-open:rotate-180">
              <path d="m4 6 4 4 4-4" />
            </svg>
          </summary>
          <div className="border-t border-rule">
            <Requisitos posicion={posicion} onCambio={setPosicion} />
          </div>
        </details>
      </div>
    </main>
  );
}

const th = "border-b border-rule bg-paper/60 px-3 py-3";

// —— status of the check, and the background columns ——

type EstadoFila = "alto" | "revisar" | "consistente" | "sin_comprobar";

const desplegable = "min-h-10 rounded-full border border-rule bg-surface px-3.5 text-sm text-ink";

type Referencias = "sin" | "esperando" | "respondidas";
/** How far the reference check got for an applicant. */
function referenciasDe(c: CandidatoPos): Referencias {
  const cts = (c.referentes ?? []).filter((ct) => ct.estado !== "borrador");
  return cts.some((ct) => ct.estado === "respondido") ? "respondidas" : cts.length ? "esperando" : "sin";
}

function estadoDe(c: CandidatoPos): EstadoFila {
  if (c.estado !== "listo" || !c.resultado) return "sin_comprobar";
  return c.resultado.veredicto === "Alto riesgo" ? "alto" : c.resultado.veredicto === "Revisar" ? "revisar" : "consistente";
}

const FILTROS: { id: EstadoFila | "todos"; texto: string }[] = [
  { id: "todos", texto: "All" },
  { id: "alto", texto: "High risk" },
  { id: "revisar", texto: "Review" },
  { id: "consistente", texto: "Consistent" },
  { id: "sin_comprobar", texto: "Not checked" },
];

/** A short status line under a value: the shared square marker and state colour. */
function Marca({ tono, children }: { tono: Tono; children: React.ReactNode }) {
  return <Estado tono={tono}>{children}</Estado>;
}

const Vacio = ({ texto = "Not stated" }: { texto?: string }) => <span className="text-sm text-muted">{texto}</span>;

function Estudios({ a }: { a: Antecedentes }) {
  const e = a.estudios;
  if (!e) return <Vacio />;
  const m = { acreditado: ["ok", "On record"], declarado: ["ninguno", "Self-reported"], no_coincide: ["riesgo", "Doesn't match"] } as const;
  return (
    <div className="flex flex-col gap-0.5" title={e.detalle}>
      <span className="line-clamp-2 text-[13px]">{e.titulo}</span>
      <Marca tono={m[e.estado][0]}>{m[e.estado][1]}</Marca>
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
      <span className="line-clamp-2 text-[13px]">
        {cs[0].nombre}
        {cs.length > 1 && <span className="text-muted"> +{cs.length - 1}</span>}
      </span>
      {malas ? (
        <Marca tono="revisar">{`${malas} not found`}</Marca>
      ) : caducadas ? (
        <Marca tono="revisar">{`${caducadas} expired`}</Marca>
      ) : (
        <Marca tono="ok">Valid</Marca>
      )}
    </div>
  );
}

function Idiomas({ a }: { a: Antecedentes }) {
  // Spanish is a given here: show the others. The language name may come in Spanish or English.
  const otros = a.idiomas.filter((i) => !ESPANOL.has(normalizarIdioma(i.idioma)));
  if (!otros.length) return <Vacio />;
  const dudas = otros.filter((i) => i.estado === "en_duda");
  return (
    <div className="flex flex-col gap-0.5" title={dudas.map((i) => i.detalle).join("\n") || undefined}>
      <span className="text-[13px]">{otros.map((i) => (i.nivel ? `${i.idioma} ${i.nivel}` : i.idioma)).join(", ")}</span>
      {dudas.length ? <Marca tono="revisar">{dudas.map((i) => i.idioma).join(", ")} in doubt</Marca> : <Marca tono="ninguno">Self-reported</Marca>}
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
      <span className="text-[13px] font-semibold">{ps.length === 1 ? "1 result" : `${ps.length} results`}</span>
      <span className="text-[12px] text-muted">{tipos.join(" · ")}</span>
    </div>
  );
}

const ESPANOL = new Set(["espanol", "castellano", "spanish"]);

function normalizarIdioma(s: string) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

/** Job stages the network confirms, out of those the CV claims. */
function Experiencia({ c }: { c: CandidatoPos }) {
  const etapas = c.resultado?.etapas;
  if (!etapas?.length) return <Vacio />;
  const ok = etapas.filter((e) => e.estado === "confirmada").length;
  const mal = etapas.filter((e) => e.estado === "contradicha").length;
  return (
    <div className="flex flex-col gap-1" title={`${ok} of ${etapas.length} stages confirmed by the network`}>
      <span className="text-sm tabular-nums">
        <span className="font-semibold">{ok}</span>
        <span className="text-muted"> / {etapas.length} verified</span>
      </span>
      <span aria-hidden className="h-1 w-14 overflow-hidden rounded-[1px] bg-rule">
        <span className="block h-full bg-ok" style={{ width: `${(ok / etapas.length) * 100}%` }} />
      </span>
      {mal > 0 && <Marca tono="riesgo">{mal === 1 ? "1 doesn't add up" : `${mal} don't add up`}</Marca>}
    </div>
  );
}

interface PropsCandidato {
  posId: string;
  c: CandidatoPos;
  onComprobar: (texto?: string) => void;
}

const iniciales = (n: string) =>
  n
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

const PASTILLA: Record<string, string> = {
  Consistente: "bg-ok-tint text-ok",
  Revisar: "bg-review-tint text-review",
  "Alto riesgo": "bg-risk-tint text-risk",
};

/** One applicant: who, how much of the CV holds up, and the verdict. Everything else is on their page. */
function FilaLimpia({ posId, c, onComprobar }: PropsCandidato) {
  const [pegar, setPegar] = useState(false);
  const etapas = c.resultado?.etapas ?? [];
  const ok = etapas.filter((e) => e.estado === "confirmada").length;
  const v = c.resultado?.veredicto;
  return (
    <li className="border-t border-rule first:border-0">
      <div className="flex items-center gap-4 px-5 py-4 hover:bg-none-tint">
        <Link href={`/positions/${posId}/candidates/${c.id}`} className="flex min-w-0 flex-1 items-center gap-4">
          <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-none-tint text-sm font-semibold text-ink">
            {iniciales(c.nombre)}
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="flex flex-wrap items-center gap-2 text-[15px] font-semibold">
              {c.nombre}
              {candidatoSimulado(c) && <MarcaSimulado motivo={candidatoSimulado(c)!} />}
            </span>
            {c.titular && <span className="truncate text-[13px] text-muted">{[c.titular, c.ciudad].filter(Boolean).join(" · ")}</span>}
          </span>
          {etapas.length > 0 && (
            <span className="hidden shrink-0 text-[13px] text-muted sm:block">
              {ok} of {etapas.length} CV lines verified
            </span>
          )}
        </Link>
        <span className="flex w-32 shrink-0 justify-end">
          {c.estado === "comprobando" ? (
            <span className="inline-flex items-center gap-2 text-sm text-muted">
              <Spinner /> Checking…
            </span>
          ) : c.estado === "pendiente" ? (
            <button onClick={() => onComprobar()} className={`${btn2} min-h-9!`}>
              Check CV
            </button>
          ) : c.estado === "error" ? (
            <button onClick={() => setPegar((x) => !x)} aria-expanded={pegar} className={`${btn2} min-h-9!`}>
              Paste the text
            </button>
          ) : v ? (
            <span className={`rounded-full px-3 py-1 text-[13px] font-semibold ${PASTILLA[v]}`}>{NOMBRE_VEREDICTO[v]}</span>
          ) : null}
        </span>
      </div>
      {c.estado === "error" && <p className="px-5 pb-3 text-[13px] text-risk">{c.error}</p>}
      {pegar && (
        <div className="px-5 pb-4">
          <PegarTexto
            onEnviar={(t) => {
              setPegar(false);
              onComprobar(t);
            }}
          />
        </div>
      )}
    </li>
  );
}

function PegarTexto({ onEnviar }: { onEnviar: (texto: string) => void }) {
  const [t, setT] = useState("");
  return (
    <div className="flex flex-col gap-2">
      <label className="text-sm font-semibold" htmlFor="pegar-cv">
        CV text
      </label>
      <textarea id="pegar-cv" value={t} onChange={(e) => setT(e.target.value)} rows={6} className={`${campo} font-mono text-xs`} />
      <button onClick={() => onEnviar(t)} disabled={!t.trim()} className={`${btn1} self-start`}>
        Check
      </button>
    </div>
  );
}

// —— Requirements of the position ——

function Requisitos({ posicion, onCambio }: { posicion: Posicion; onCambio: (p: Posicion) => void }) {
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
      <div className="flex flex-col gap-1">
        <h2 id="req" className="text-lg font-bold">
          Priorities
        </h2>
        {posicion.documentos.length > 0 && (
          <p className="text-[13px] text-muted">Read from {posicion.documentos.join(", ")}</p>
        )}
      </div>
      {posicion.enfoque && !leyendo && (
        <p className="rounded-control border-l-4 border-accent bg-accent-tint px-3.5 py-2.5 text-sm text-ink">
          {posicion.enfoque}
        </p>
      )}

      {leyendo && (
        <p className="inline-flex items-center gap-2 text-sm text-muted">
          <Spinner /> Reading…
        </p>
      )}
      {error && <Aviso>{error}</Aviso>}

      {posicion.requisitos.length === 0 && !leyendo ? (
        <p className="text-sm text-muted">
          No requirements yet. Write below what you&apos;re looking for.
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-rule">
          {posicion.requisitos.map((r) => (
            <li key={r.id} className="flex items-start justify-between gap-2 py-1.5">
              <span className="flex min-w-0 flex-1 flex-col items-start gap-0.5">
                <button
                  onClick={() => guardar(posicion.requisitos.map((x) => (x.id === r.id ? { ...x, critico: !x.critico } : x)))}
                  title="Switch between must-have and nice-to-have"
                  className="-my-1 flex min-h-9 shrink-0 items-center"
                >
                  {r.critico ? <Etiqueta fuerte>Must-have</Etiqueta> : <Etiqueta>Nice-to-have</Etiqueta>}
                </button>
                <span className="text-sm">{r.texto}</span>
              </span>
              <button
                onClick={() => guardar(posicion.requisitos.filter((x) => x.id !== r.id))}
                aria-label={`Remove "${r.texto}"`}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-panel text-muted hover:bg-none-tint hover:text-ink"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}

      <form
        className="flex flex-col gap-2 rounded-control bg-paper p-3"
        onSubmit={(e) => {
          e.preventDefault();
          const body = new FormData();
          body.append("texto", texto);
          body.append("nombre", "Your notes");
          leer(body);
        }}
      >
        <label htmlFor="notas-pos" className="text-sm font-semibold">
          Write what you know about the position
        </label>
        <textarea
          id="notas-pos"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && texto.trim()) e.currentTarget.form?.requestSubmit();
          }}
          rows={4}
          disabled={leyendo}
          placeholder="A requirement, what the hiring manager told you, or a link to the posting"
          className={`${campo} min-h-0! bg-surface py-2.5 text-sm`}
        />
        <button type="submit" disabled={!texto.trim() || leyendo} className={`${btn1} self-start`}>
          {leyendo && <Spinner />} Update from notes
        </button>
      </form>
      <div className="flex flex-col items-start gap-1">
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
        <button onClick={() => input.current?.click()} disabled={leyendo} className={enlace}>
          Upload the posting or a document
        </button>
      </div>
    </section>
  );
}

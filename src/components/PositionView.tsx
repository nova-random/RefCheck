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
  Chip,
  ChipVeredicto,
  campo,
  enlace,
  Miga,
  Spinner,
  tarjeta,
} from "@/components/ui";
import { api, usePosicion } from "@/lib/client";
import { dondePublicada, type CandidatoPos, type Posicion, type Requisito } from "@/lib/positions";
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

  if (error) return <main className="mx-auto w-full max-w-6xl px-6 pt-8"><Aviso>{error}</Aviso></main>;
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
    dondePublicada(posicion) ? `publicada en ${dondePublicada(posicion)}` : null,
    `${posicion.candidatos.length} ${posicion.candidatos.length === 1 ? "candidato" : "candidatos"}`,
    pendientes.length ? `${pendientes.length} sin comprobar` : null,
  ].filter(Boolean);

  const cuenta = (e: EstadoFila) => filas.filter((f) => estadoDe(f.c) === e).length;
  // A filter left empty (say, the last unchecked CV got checked) falls back to everyone.
  const activo = filtro !== "todos" && cuenta(filtro) === 0 ? "todos" : filtro;
  const visibles = activo === "todos" ? filas : filas.filter((f) => estadoDe(f.c) === activo);

  return (
    <main className="mx-auto flex w-full max-w-[1440px] flex-col gap-5 px-4 pb-14 pt-5 sm:px-6">
      <div className="flex flex-col gap-2.5">
        <Miga pasos={[{ href: "/", texto: "Posiciones" }, { texto: posicion.titulo }]} />
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex min-w-72 flex-1 flex-col gap-1.5">
            <h1 className="text-3xl font-bold tracking-tight">{posicion.titulo}</h1>
            <p className="text-[15px] text-zinc-500">{sub.join(" · ")}</p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            {pendientes.some((c) => c.estado === "pendiente") && (
              <button onClick={comprobarPendientes} disabled={comprobandoTodos} className={btn2}>
                {comprobandoTodos && <Spinner />} Comprobar pendientes ({pendientes.filter((c) => c.estado === "pendiente").length})
              </button>
            )}
            <Link href={`/positions/${id}/add`} className={btn1}>
              <svg aria-hidden width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                <path d="M8 3v10M3 8h10" />
              </svg>
              Añadir candidatos
            </Link>
          </div>
        </div>
      </div>

      {/* Candidates on the left, what the position asks for on the right (below them on smaller screens). */}
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        {filas.length === 0 ? (
          <div className={`${tarjeta} flex flex-col items-center gap-3 p-10 text-center`}>
            <p className="text-lg font-semibold">Sin candidatos todavía</p>
            <p className="max-w-md text-sm text-zinc-500">
              Sube sus CV en PDF o tráelos de tu ATS y se comprueban solos. Los ordenaremos según las prioridades de esta posición.
            </p>
            <Link href={`/positions/${id}/add`} className={btn1}>
              Añadir candidatos
            </Link>
          </div>
        ) : (
          <section aria-labelledby="cola" className="flex min-w-0 flex-col gap-3">
            <div className="flex flex-col gap-1">
              <h2 id="cola" className="text-lg font-bold">
                Orden de validación
              </h2>
              <p className="text-[13px] text-zinc-500">Primero, quien apoya lo imprescindible en etapas que no cuadran con la red.</p>
            </div>

            <div role="group" aria-label="Filtrar candidatos" className="flex flex-wrap gap-1.5">
              {FILTROS.filter((f) => f.id === "todos" || cuenta(f.id) > 0).map((f) => {
                const n = f.id === "todos" ? filas.length : cuenta(f.id);
                const on = activo === f.id;
                return (
                  <button
                    key={f.id}
                    onClick={() => setFiltro(f.id)}
                    aria-pressed={on}
                    className={`inline-flex min-h-10 items-center gap-2 rounded-full border px-3.5 text-sm font-medium ${
                      on ? "border-zinc-900 bg-zinc-900 text-white" : "border-stone-200 bg-white text-zinc-700 hover:border-zinc-400"
                    }`}
                  >
                    {f.texto}
                    <span className={`tabular-nums ${on ? "text-zinc-300" : "text-zinc-500"}`}>{n}</span>
                  </button>
                );
              })}
            </div>

            <div className="hidden overflow-x-auto rounded-xl border border-stone-200 bg-white md:block">
              <table className="w-full min-w-[960px] border-separate border-spacing-0 text-left">
                <thead>
                  <tr className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                    <th scope="col" className={`${th} w-10 text-right`}>
                      <span className="sr-only">Orden</span>#
                    </th>
                    <th scope="col" className={th}>Candidato</th>
                    <th scope="col" className={`${th} w-32`}>Estado</th>
                    <th scope="col" className={`${th} w-24`}>Requisitos</th>
                    <th scope="col" className={`${th} w-[15%]`}>Estudios</th>
                    <th scope="col" className={`${th} w-[15%]`}>Certificaciones</th>
                    <th scope="col" className={`${th} w-[13%]`}>Idiomas</th>
                    <th scope="col" className={`${th} w-28`}>Público</th>
                  </tr>
                </thead>
                <tbody>
                  {visibles.map(({ c, pr }) => (
                    <Fila
                      key={c.id}
                      posId={id}
                      orden={filas.findIndex((f) => f.c.id === c.id) + 1}
                      c={c}
                      pr={pr}
                      requisitos={posicion.requisitos.length}
                      onComprobar={(t) => comprobar(c, t)}
                    />
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-col gap-2.5 md:hidden">
              {visibles.map(({ c }) => (
                <TarjetaCandidato
                  key={c.id}
                  posId={id}
                  c={c}
                  onComprobar={(t) => comprobar(c, t)}
                />
              ))}
            </div>
            <p className="text-[13px] text-zinc-500">Al pulsar un candidato se abre su ficha con el check completo.</p>
          </section>
        )}

        <aside aria-label="Prioridades de la posición" className="xl:sticky xl:top-4 xl:max-h-[calc(100dvh-2rem)] xl:overflow-y-auto">
          <Requisitos posicion={posicion} onCambio={setPosicion} />
        </aside>
      </div>
    </main>
  );
}

const th = "border-b border-stone-100 bg-stone-50/60 px-3 py-3";

// —— status of the check, and the background columns ——

type EstadoFila = "alto" | "revisar" | "consistente" | "sin_comprobar";

function estadoDe(c: CandidatoPos): EstadoFila {
  if (c.estado !== "listo" || !c.resultado) return "sin_comprobar";
  return c.resultado.veredicto === "Alto riesgo" ? "alto" : c.resultado.veredicto === "Revisar" ? "revisar" : "consistente";
}

const FILTROS: { id: EstadoFila | "todos"; texto: string }[] = [
  { id: "todos", texto: "Todos" },
  { id: "alto", texto: "Alto riesgo" },
  { id: "revisar", texto: "Revisar" },
  { id: "consistente", texto: "Consistentes" },
  { id: "sin_comprobar", texto: "Sin comprobar" },
];

const TONO_MARCA = { verde: "text-emerald-800", ambar: "text-amber-800", rojo: "text-red-800", gris: "text-zinc-500" } as const;

/** A short coloured status line under a value. */
function Marca({ tono, children }: { tono: keyof typeof TONO_MARCA; children: React.ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1 text-[12px] font-semibold ${TONO_MARCA[tono]}`}>
      <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${tono === "verde" ? "bg-emerald-600" : tono === "ambar" ? "bg-amber-500" : tono === "rojo" ? "bg-red-600" : "bg-zinc-400"}`} />
      {children}
    </span>
  );
}

const Vacio = ({ texto = "—" }: { texto?: string }) => <span className="text-sm text-zinc-400">{texto}</span>;

function Estudios({ a }: { a: Antecedentes }) {
  const e = a.estudios;
  if (!e) return <Vacio />;
  const m = { acreditado: ["verde", "Acreditado"], declarado: ["gris", "Declarado"], no_coincide: ["rojo", "No coincide"] } as const;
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
        {cs.length > 1 && <span className="text-zinc-500"> +{cs.length - 1}</span>}
      </span>
      {malas ? (
        <Marca tono="rojo">{malas === 1 ? "1 no encontrada" : `${malas} no encontradas`}</Marca>
      ) : caducadas ? (
        <Marca tono="ambar">{caducadas === 1 ? "1 caducada" : `${caducadas} caducadas`}</Marca>
      ) : (
        <Marca tono="verde">{cs.length === 1 ? "Vigente" : "Vigentes"}</Marca>
      )}
    </div>
  );
}

function Idiomas({ a }: { a: Antecedentes }) {
  // Spanish is a given here: show the others.
  const otros = a.idiomas.filter((i) => normalizarIdioma(i.idioma) !== "espanol");
  if (!otros.length) return <Vacio />;
  const dudas = otros.filter((i) => i.estado === "en_duda");
  return (
    <div className="flex flex-col gap-0.5" title={dudas.map((i) => i.detalle).join("\n") || undefined}>
      <span className="text-[13px]">{otros.map((i) => (i.nivel ? `${i.idioma} ${i.nivel}` : i.idioma)).join(", ")}</span>
      {dudas.length ? <Marca tono="ambar">{dudas.map((i) => i.idioma).join(", ")} en duda</Marca> : <Marca tono="gris">Declarados</Marca>}
    </div>
  );
}

const TIPO_PUBLICO = { articulo: "Artículo", concurso: "Contrato público", charla: "Charla", registro: "Registro" } as const;

function Publico({ a }: { a: Antecedentes }) {
  const ps = a.publico;
  if (!ps.length) return <Vacio texto="Nada encontrado" />;
  const tipos = [...new Set(ps.map((p) => TIPO_PUBLICO[p.tipo]))];
  return (
    <div className="flex flex-col gap-0.5" title={ps.map((p) => `${p.anio} · ${p.titulo} (${p.fuente})`).join("\n")}>
      <span className="text-[13px] font-semibold">{ps.length === 1 ? "1 resultado" : `${ps.length} resultados`}</span>
      <span className="text-[12px] text-zinc-500">{tipos.join(" · ")}</span>
    </div>
  );
}

function normalizarIdioma(s: string) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

function cobertura(pr: Prioridad, total: number) {
  if (!total || !pr.coberturas.length) return null;
  return { ok: pr.coberturas.filter((x) => x.estado === "confirmado").length, total };
}

interface PropsCandidato {
  posId: string;
  c: CandidatoPos;
  pr: Prioridad;
  onComprobar: (texto?: string) => void;
}

function Fila({ posId, orden, c, pr, requisitos, onComprobar }: PropsCandidato & { orden: number; requisitos: number }) {
  const [pegar, setPegar] = useState(false);
  const cob = cobertura(pr, requisitos);
  const td = "border-b border-stone-100 px-3 py-3 align-top group-last:border-0";
  return (
    <>
      <tr className="group hover:bg-stone-50">
        <td className={`${td} pt-3.5 text-right text-sm font-semibold tabular-nums text-zinc-400`}>{orden}</td>
        <th scope="row" className={`${td} font-normal`}>
          <Link href={`/positions/${posId}/candidates/${c.id}`} className="flex flex-col gap-0.5 hover:text-blue-800">
            <span className="text-[15px] font-semibold">{c.nombre}</span>
            {c.titular && <span className="line-clamp-2 text-[13px] text-zinc-500">{[c.titular, c.ciudad].filter(Boolean).join(" · ")}</span>}
          </Link>
        </th>
        <td className={td}>
          {/* The check's state lives here too: checking, failed (paste the text), or waiting. */}
          {c.estado === "comprobando" ? (
            <span className="inline-flex items-center gap-2 pt-0.5 text-sm text-zinc-500">
              <Spinner /> Comprobando…
            </span>
          ) : c.estado === "error" ? (
            <div className="flex flex-col items-start gap-0.5">
              <span className="text-[13px] text-red-800">{c.error}</span>
              <button onClick={() => setPegar((x) => !x)} aria-expanded={pegar} className={`${enlace} min-h-0! py-1`}>
                Pegar el texto
              </button>
            </div>
          ) : (
            <div className="flex flex-col items-start gap-1">
              <ChipVeredicto veredicto={c.resultado?.veredicto ?? null} />
              {c.estado === "pendiente" && (
                <button onClick={() => onComprobar()} className={`${enlace} min-h-0! py-1`}>
                  Comprobar ahora
                </button>
              )}
            </div>
          )}
        </td>
        <td className={td}>
          {cob ? (
            <div className="flex flex-col gap-1.5 pt-1" title={`${cob.ok} de ${cob.total} requisitos confirmados con la red`}>
              <span className="text-sm tabular-nums">
                <span className="font-semibold">{cob.ok}</span>
                <span className="text-zinc-500"> / {cob.total}</span>
              </span>
              <span aria-hidden className="h-1 w-14 overflow-hidden rounded-full bg-stone-200">
                <span className="block h-full rounded-full bg-emerald-600" style={{ width: `${(cob.ok / cob.total) * 100}%` }} />
              </span>
            </div>
          ) : (
            <span className="text-sm text-zinc-400">—</span>
          )}
        </td>
        {c.antecedentes ? (
          <>
            <td className={td}>
              <Estudios a={c.antecedentes} />
            </td>
            <td className={td}>
              <Certificaciones a={c.antecedentes} />
            </td>
            <td className={td}>
              <Idiomas a={c.antecedentes} />
            </td>
            <td className={td}>
              <Publico a={c.antecedentes} />
            </td>
          </>
        ) : (
          <td colSpan={4} className={`${td} text-sm text-zinc-400`}>
            Se completa al comprobar el CV.
          </td>
        )}
      </tr>
      {pegar && (
        <tr>
          <td colSpan={8} className="border-b border-stone-100 px-3 py-3">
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

function TarjetaCandidato({ posId, c, onComprobar }: Omit<PropsCandidato, "pr">) {
  const [pegar, setPegar] = useState(false);
  return (
    <div className={`${tarjeta} flex flex-col gap-2.5 p-4`}>
      <Link href={`/positions/${posId}/candidates/${c.id}`} className="flex items-start justify-between gap-3">
        <span className="flex flex-col">
          <span className="text-base font-semibold">{c.nombre}</span>
          {c.titular && <span className="text-[13px] text-zinc-500">{c.titular}</span>}
        </span>
        <ChipVeredicto veredicto={c.resultado?.veredicto ?? null} />
      </Link>
      {c.antecedentes && (
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-t border-stone-100 pt-3">
          {(
            [
              ["Estudios", Estudios],
              ["Certificaciones", Certificaciones],
              ["Idiomas", Idiomas],
              ["Público", Publico],
            ] as const
          ).map(([t, Celda]) => (
            <div key={t} className="flex min-w-0 flex-col gap-1">
              <dt className="text-[12px] font-semibold uppercase tracking-wide text-zinc-500">{t}</dt>
              <dd>
                <Celda a={c.antecedentes!} />
              </dd>
            </div>
          ))}
        </dl>
      )}
      {c.estado === "comprobando" && (
        <span className="inline-flex items-center gap-2 text-sm text-zinc-500">
          <Spinner /> Comprobando…
        </span>
      )}
      {c.estado === "pendiente" && (
        <button onClick={() => onComprobar()} className={`${btn2} self-start`}>
          Comprobar ahora
        </button>
      )}
      {c.estado === "error" && (
        <>
          <p className="text-sm text-red-800">{c.error}</p>
          {pegar ? (
            <PegarTexto
              onEnviar={(t) => {
                setPegar(false);
                onComprobar(t);
              }}
            />
          ) : (
            <button onClick={() => setPegar(true)} className={`${btn2} self-start`}>
              Pegar el texto
            </button>
          )}
        </>
      )}
    </div>
  );
}

function PegarTexto({ onEnviar }: { onEnviar: (texto: string) => void }) {
  const [t, setT] = useState("");
  return (
    <div className="flex flex-col gap-2">
      <label className="text-sm font-semibold" htmlFor="pegar-cv">
        Texto del CV
      </label>
      <textarea id="pegar-cv" value={t} onChange={(e) => setT(e.target.value)} rows={6} className={`${campo} font-mono text-xs`} />
      <button onClick={() => onEnviar(t)} disabled={!t.trim()} className={`${btn1} self-start`}>
        Comprobar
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
          Prioridades
        </h2>
        <p className="text-[13px] text-zinc-500">
          {posicion.documentos.length
            ? `Leído de ${posicion.documentos.join(", ")}. `
            : posicion.requisitos.length && posicion.fuente !== "ejemplo"
              ? "Leído de la oferta. "
              : ""}
          Lo imprescindible decide a quién validar primero.
        </p>
      </div>
      {posicion.enfoque && !leyendo && (
        <p className="rounded-[10px] border-l-4 border-blue-700 bg-blue-50 px-3.5 py-2.5 text-sm text-zinc-900">
          {posicion.enfoque}
        </p>
      )}

      {leyendo && (
        <p className="inline-flex items-center gap-2 text-sm text-zinc-600">
          <Spinner /> Claude está leyendo y ajustando los requisitos y la prioridad…
        </p>
      )}
      {error && <Aviso>{error}</Aviso>}

      {posicion.requisitos.length === 0 && !leyendo ? (
        <p className="text-sm text-zinc-500">
          Aún no hay requisitos. Escribe abajo qué buscas, o sube la oferta, y Claude sacará lo que se puede comprobar
          con la trayectoria.
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-stone-100">
          {posicion.requisitos.map((r) => (
            <li key={r.id} className="flex items-start justify-between gap-2 py-1.5">
              <span className="flex min-w-0 flex-1 flex-col items-start gap-0.5">
                <button
                  onClick={() => guardar(posicion.requisitos.map((x) => (x.id === r.id ? { ...x, critico: !x.critico } : x)))}
                  title="Cambiar entre imprescindible y valorable"
                  className="-my-1 flex min-h-9 shrink-0 items-center"
                >
                  {r.critico ? <Chip tono="azul">Imprescindible</Chip> : <Chip tono="gris">Valorable</Chip>}
                </button>
                <span className="text-sm">{r.texto}</span>
              </span>
              <button
                onClick={() => guardar(posicion.requisitos.filter((x) => x.id !== r.id))}
                aria-label={`Quitar «${r.texto}»`}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-zinc-400 hover:bg-stone-100 hover:text-zinc-700"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}

      <form
        className="flex flex-col gap-2 rounded-[10px] bg-stone-50 p-3"
        onSubmit={(e) => {
          e.preventDefault();
          const body = new FormData();
          body.append("texto", texto);
          body.append("nombre", "Tus notas");
          leer(body);
        }}
      >
        <label htmlFor="notas-pos" className="text-sm font-semibold">
          Escribe lo que sepas de la posición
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
          placeholder="Lo que te dijo el hiring manager, qué falló en la última contratación, un requisito («3+ años de backend en Java») o el enlace a la oferta"
          className={`${campo} min-h-0! bg-white py-2.5 text-sm`}
        />
        <button type="submit" disabled={!texto.trim() || leyendo} className={`${btn1} self-start`}>
          {leyendo && <Spinner />} Sacar conclusiones
        </button>
        <span className="text-[13px] text-zinc-500">Claude ajusta los requisitos y la prioridad con lo que escribas.</span>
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
          Subir la oferta o un documento
        </button>
        <p className="text-xs text-zinc-500">
          Solo cuentan los requisitos que se ven en la trayectoria: puestos, tecnologías en el nombre del puesto, sectores y años.
        </p>
      </div>
    </section>
  );
}

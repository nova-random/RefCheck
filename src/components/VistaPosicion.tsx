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
  ChipPrioridad,
  ChipVeredicto,
  campo,
  enlace,
  Miga,
  Spinner,
  tarjeta,
} from "@/components/ui";
import { api, mensajeAutorizacion, usePosicion } from "@/lib/cliente";
import { dondePublicada, type CandidatoPos, type Posicion, type Requisito } from "@/lib/posiciones";
import { prioridad, type Prioridad } from "@/lib/prioridad";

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

  if (error) return <main className="mx-auto w-full max-w-6xl px-6 pt-8"><Aviso>{error}</Aviso></main>;
  if (!posicion) return <Cargando />;

  const pendientes = posicion.candidatos.filter((c) => c.estado === "pendiente" || c.estado === "error");

  async function comprobar(c: CandidatoPos, texto?: string) {
    ponerCandidato({ ...c, estado: "comprobando", error: null });
    const body = new FormData();
    if (texto) body.append("texto", texto);
    try {
      const d = await api<{ candidato: CandidatoPos }>(`/api/posiciones/${id}/candidatos/${c.id}/comprobar`, { method: "POST", body });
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

  async function autorizacion(c: CandidatoPos, valor: CandidatoPos["autorizacion"]) {
    if (valor === "pedida") await navigator.clipboard?.writeText(mensajeAutorizacion(c.nombre, posicion!.titulo)).catch(() => {});
    ponerCandidato({ ...c, autorizacion: valor });
    await api(`/api/posiciones/${id}/candidatos/${c.id}`, { method: "PATCH", json: { autorizacion: valor } }).catch(() => {});
  }

  const sub = [
    posicion.departamento,
    posicion.ubicacion,
    dondePublicada(posicion) ? `publicada en ${dondePublicada(posicion)}` : null,
    `${posicion.candidatos.length} ${posicion.candidatos.length === 1 ? "candidato" : "candidatos"}`,
    pendientes.length ? `${pendientes.length} sin comprobar` : null,
  ].filter(Boolean);

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-6 pb-14 pt-5">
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
            <Link href={`/posiciones/${id}/anadir`} className={btn1}>
              <svg aria-hidden width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                <path d="M8 3v10M3 8h10" />
              </svg>
              Añadir candidatos
            </Link>
          </div>
        </div>
      </div>

      <Requisitos posicion={posicion} onCambio={setPosicion} />

      {filas.length === 0 ? (
        <div className={`${tarjeta} flex flex-col items-center gap-3 p-10 text-center`}>
          <p className="text-lg font-semibold">Sin candidatos todavía</p>
          <p className="max-w-md text-sm text-zinc-500">
            Sube sus CV en PDF y se comprueban solos. Los ordenaremos según lo que pide esta posición.
          </p>
          <Link href={`/posiciones/${id}/anadir`} className={btn1}>
            Añadir candidatos
          </Link>
        </div>
      ) : (
        <section aria-labelledby="cola" className="flex flex-col gap-2.5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="cola" className="text-lg font-bold">
              Orden de validación
            </h2>
            <p className="text-[13px] text-zinc-500">
              Primero, quien apoya lo imprescindible en etapas que no cuadran con la red.
            </p>
          </div>

          <div className="hidden overflow-hidden rounded-xl border border-stone-200 bg-white lg:block">
            <table className="w-full border-separate border-spacing-0 text-left">
              <thead>
                <tr className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                  <th scope="col" className="w-[24%] border-b border-stone-100 px-4 py-3.5">Candidato</th>
                  <th scope="col" className="w-[12%] border-b border-stone-100 px-4 py-3.5">Veredicto</th>
                  <th scope="col" className="w-[26%] border-b border-stone-100 px-4 py-3.5">Qué validar</th>
                  <th scope="col" className="w-[22%] border-b border-stone-100 px-4 py-3.5">Siguiente paso</th>
                  <th scope="col" className="w-[16%] border-b border-stone-100 px-4 py-3.5">Referencias</th>
                </tr>
              </thead>
              <tbody>
                {filas.map(({ c, pr }) => (
                  <Fila
                    key={c.id}
                    posId={id}
                    c={c}
                    pr={pr}
                    requisitos={posicion.requisitos.length}
                    onComprobar={(t) => comprobar(c, t)}
                    onAutorizacion={(v) => autorizacion(c, v)}
                  />
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col gap-2.5 lg:hidden">
            {filas.map(({ c, pr }) => (
              <TarjetaCandidato
                key={c.id}
                posId={id}
                c={c}
                pr={pr}
                onComprobar={(t) => comprobar(c, t)}
                onAutorizacion={(v) => autorizacion(c, v)}
              />
            ))}
          </div>
          <p className="text-[13px] text-zinc-500">Al pulsar un candidato se abre su ficha con el check completo.</p>
        </section>
      )}
    </main>
  );
}

function resumenCobertura(pr: Prioridad, total: number) {
  if (!total || !pr.coberturas.length) return null;
  const ok = pr.coberturas.filter((x) => x.estado === "confirmado").length;
  return `${ok} de ${total} requisitos confirmados`;
}

interface PropsCandidato {
  posId: string;
  c: CandidatoPos;
  pr: Prioridad;
  onComprobar: (texto?: string) => void;
  onAutorizacion: (v: CandidatoPos["autorizacion"]) => void;
}

function Fila({ posId, c, pr, requisitos, onComprobar, onAutorizacion }: PropsCandidato & { requisitos: number }) {
  const [pegar, setPegar] = useState(false);
  const enRed = c.resultado?.candidato ? "Miembro de la red" : c.resultado ? "Fuera de la red" : c.fichero ?? "CV recibido";
  const td = "border-b border-stone-100 px-4 py-3.5 align-top group-last:border-0";
  return (
    <>
      <tr className="group hover:bg-stone-50">
        <th scope="row" className={`${td} font-normal`}>
          <Link href={`/posiciones/${posId}/candidatos/${c.id}`} className="flex min-h-11 flex-col gap-0.5 hover:text-blue-800">
            <span className="text-[15px] font-semibold">{c.nombre}</span>
            {c.titular && <span className="text-[13px] text-zinc-500">{[c.titular, c.ciudad].filter(Boolean).join(" · ")}</span>}
            <span className="text-[13px] text-zinc-500">{enRed}</span>
          </Link>
        </th>
        <td className={td}>
          <div className="flex flex-col items-start gap-1.5">
            <ChipPrioridad nivel={pr.nivel} />
            {c.resultado && <ChipVeredicto veredicto={c.resultado.veredicto} />}
          </div>
        </td>
        <td className={td}>
          {c.estado === "comprobando" ? (
            <span className="inline-flex items-center gap-2 text-sm text-zinc-500">
              <Spinner /> Comprobando…
            </span>
          ) : c.estado === "error" ? (
            <span className="text-sm text-red-800">{c.error}</span>
          ) : c.estado === "pendiente" ? (
            <span className="text-sm text-zinc-500">—</span>
          ) : (
            <div className="flex flex-col gap-0.5">
              <span className={`text-sm font-semibold ${pr.nivel === "alta" ? "text-red-800" : pr.nivel === "media" ? "text-amber-800" : ""}`}>
                {pr.titular}
              </span>
              {resumenCobertura(pr, requisitos) && <span className="text-[13px] text-zinc-500">{resumenCobertura(pr, requisitos)}</span>}
            </div>
          )}
        </td>
        <td className={td}>
          {c.estado === "pendiente" ? (
            <button onClick={() => onComprobar()} className={btn2}>
              Comprobar ahora
            </button>
          ) : c.estado === "error" ? (
            <button onClick={() => setPegar((x) => !x)} className={btn2}>
              Pegar el texto
            </button>
          ) : c.estado === "listo" ? (
            <span className="text-sm text-zinc-700">{pr.siguiente}</span>
          ) : null}
        </td>
        <td className={td}>
          {c.estado === "listo" && <Autorizacion c={c} onCambio={onAutorizacion} />}
        </td>
      </tr>
      {pegar && (
        <tr>
          <td colSpan={5} className="border-b border-stone-100 px-4 py-3">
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

function TarjetaCandidato({ posId, c, pr, onComprobar, onAutorizacion }: PropsCandidato) {
  const [pegar, setPegar] = useState(false);
  return (
    <div className={`${tarjeta} flex flex-col gap-2.5 p-4`}>
      <Link href={`/posiciones/${posId}/candidatos/${c.id}`} className="flex items-start justify-between gap-3">
        <span className="flex flex-col">
          <span className="text-base font-semibold">{c.nombre}</span>
          {c.titular && <span className="text-[13px] text-zinc-500">{c.titular}</span>}
        </span>
        <ChipPrioridad nivel={pr.nivel} />
      </Link>
      {c.estado === "listo" && (
        <>
          <p className="text-sm">
            <span className={`font-semibold ${pr.nivel === "alta" ? "text-red-800" : pr.nivel === "media" ? "text-amber-800" : ""}`}>
              {pr.titular}
            </span>
          </p>
          <p className="text-[13px] text-zinc-500">{pr.siguiente}</p>
          <Autorizacion c={c} onCambio={onAutorizacion} />
        </>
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

function Autorizacion({ c, onCambio }: { c: CandidatoPos; onCambio: (v: CandidatoPos["autorizacion"]) => void }) {
  if (!c.resultado?.referentes.length) return <span className="text-[13px] text-zinc-500">Nadie en la red</span>;
  if (c.autorizacion === "si") return <span className="text-sm font-semibold text-emerald-800">Autorizado</span>;
  if (c.autorizacion === "pedida")
    return (
      <div className="flex flex-col items-start">
        <span className="text-[13px] text-amber-800">Pedida · mensaje copiado</span>
        <button onClick={() => onCambio("si")} className={enlace}>
          Ha dicho que sí
        </button>
      </div>
    );
  return (
    <div className="flex flex-col items-start gap-1.5">
      <span className="text-[13px] text-amber-800">Sin autorizar</span>
      <button onClick={() => onCambio("pedida")} className={btn2} title="Copia un mensaje para pedírsela al candidato">
        Pedir autorización
      </button>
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

const VACIAS = new Set("de del la las el los en con para por y o a un una al años ano anos año experiencia mínimo minimo más mas como".split(" "));
function palabrasDe(texto: string) {
  return [
    ...new Set(
      texto
        .toLowerCase()
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .split(/[^a-z0-9+#.]+/)
        .filter((w) => w.length >= 2 && !VACIAS.has(w) && !/^\d+\+?$/.test(w)),
    ),
  ];
}

function Requisitos({ posicion, onCambio }: { posicion: Posicion; onCambio: (p: Posicion) => void }) {
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [modoTexto, setModoTexto] = useState(false);
  const [texto, setTexto] = useState("");
  const [nuevo, setNuevo] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const leyendo = subiendo || posicion.requisitosEstado === "leyendo";

  async function guardar(requisitos: Requisito[]) {
    onCambio({ ...posicion, requisitos });
    try {
      const d = await api<{ posicion: Posicion }>(`/api/posiciones/${posicion.id}`, { method: "PATCH", json: { requisitos } });
      onCambio(d.posicion);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function leer(body: FormData) {
    setSubiendo(true);
    setError(null);
    try {
      const d = await api<{ posicion: Posicion }>(`/api/posiciones/${posicion.id}/requisitos`, { method: "POST", body });
      onCambio(d.posicion);
      setTexto("");
      setModoTexto(false);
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
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 id="req" className="text-lg font-bold">
            Qué importa en esta posición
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
        <div className="flex flex-wrap gap-2">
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
          <button onClick={() => input.current?.click()} disabled={leyendo} className={btn2}>
            Subir documento
          </button>
          <button onClick={() => setModoTexto((x) => !x)} disabled={leyendo} className={btn2}>
            Pegar texto o enlace
          </button>
        </div>
      </div>

      {posicion.enfoque && !leyendo && (
        <p className="rounded-[10px] border-l-4 border-blue-700 bg-blue-50 px-3.5 py-2.5 text-[15px] text-zinc-900">
          <span className="font-semibold text-blue-900">Prioridad de validación. </span>
          {posicion.enfoque}
        </p>
      )}

      {leyendo && (
        <p className="inline-flex items-center gap-2 text-sm text-zinc-600">
          <Spinner /> Claude está leyendo el documento y ajustando los requisitos…
        </p>
      )}
      {error && <Aviso>{error}</Aviso>}

      {modoTexto && !leyendo && (
        <div className="flex flex-col gap-2">
          <label htmlFor="doc-texto" className="text-sm font-semibold">
            Oferta, scorecard o notas del hiring manager
          </label>
          <textarea
            id="doc-texto"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            rows={5}
            placeholder="Pega el texto o un enlace a la oferta (de LinkedIn, mejor el texto)"
            className={campo}
          />
          <button
            onClick={() => {
              const body = new FormData();
              body.append("texto", texto);
              leer(body);
            }}
            disabled={!texto.trim()}
            className={`${btn1} self-start`}
          >
            Leer y actualizar requisitos
          </button>
        </div>
      )}

      {posicion.requisitos.length === 0 && !leyendo ? (
        <p className="text-sm text-zinc-500">
          Aún no hay requisitos. Sube la oferta o un documento de la posición y Claude sacará lo que se puede comprobar
          con la trayectoria.
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-stone-100">
          {posicion.requisitos.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-2">
              <span className="flex min-w-0 flex-1 items-center gap-2.5">
                <button
                  onClick={() => guardar(posicion.requisitos.map((x) => (x.id === r.id ? { ...x, critico: !x.critico } : x)))}
                  title="Cambiar entre imprescindible y valorable"
                  className="min-h-11 shrink-0"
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
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!nuevo.trim()) return;
          const anos = /(\d+)\s*\+?\s*a[ñn]os?/i.exec(nuevo);
          guardar([
            ...posicion.requisitos,
            {
              id: `n${Date.now()}`,
              texto: nuevo.trim(),
              palabras: palabrasDe(nuevo),
              anos_minimos: anos ? Number(anos[1]) : null,
              critico: true,
            },
          ]);
          setNuevo("");
        }}
      >
        <label htmlFor="nuevo-req" className="sr-only">
          Añadir requisito
        </label>
        <input
          id="nuevo-req"
          value={nuevo}
          onChange={(e) => setNuevo(e.target.value)}
          placeholder="Añadir requisito, p. ej. «3+ años de backend en Java»"
          className={`${campo} min-w-64 flex-1`}
        />
        <button type="submit" disabled={!nuevo.trim()} className={btn2}>
          Añadir
        </button>
      </form>
      <p className="text-xs text-zinc-500">
        Solo cuentan los requisitos que se ven en la trayectoria: puestos, tecnologías en el nombre del puesto, sectores y años.
      </p>
    </section>
  );
}

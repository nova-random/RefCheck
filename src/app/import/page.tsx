"use client";
// Bring positions in: from a public job board (no key), from a posting or hiring document read by Claude,
// or by hand. Imported postings get their requirements read right after, in the background.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { PlatformLogo } from "@/components/PlatformLogo";
import { Aviso, btn1, btn2, Chip, campo, enlace, Miga, Spinner, tarjeta } from "@/components/ui";
import { api } from "@/lib/client";
import type { Empresa } from "@/lib/company";
import type { FuentePosicion, OfertaAgrupada, OfertaLeida, Posicion } from "@/lib/positions";

const PLATAFORMAS: { id: FuentePosicion; nombre: string; ejemplo: string; nota?: string }[] = [
  { id: "personio", nombre: "Personio", ejemplo: "tuempresa.jobs.personio.de" },
  { id: "greenhouse", nombre: "Greenhouse", ejemplo: "boards.greenhouse.io/tuempresa" },
  { id: "lever", nombre: "Lever", ejemplo: "jobs.lever.co/tuempresa" },
  { id: "ashby", nombre: "Ashby", ejemplo: "jobs.ashbyhq.com/tuempresa" },
  { id: "workable", nombre: "Workable", ejemplo: "apply.workable.com/tuempresa" },
  { id: "smartrecruiters", nombre: "SmartRecruiters", ejemplo: "jobs.smartrecruiters.com/TuEmpresa" },
  { id: "recruitee", nombre: "Recruitee", ejemplo: "tuempresa.recruitee.com" },
  {
    id: "infojobs",
    nombre: "InfoJobs",
    ejemplo: "Nombre de tu empresa en InfoJobs",
    nota: "Con la clave gratuita de InfoJobs leemos tus ofertas reales. Sin ella, simulamos las que tu ATS publica allí.",
  },
  {
    id: "linkedin",
    nombre: "LinkedIn",
    ejemplo: "Nombre de tu empresa en LinkedIn",
    nota: "LinkedIn no deja leer las ofertas de una empresa. Simulamos las que tu ATS le envía; para una oferta suelta, pega su texto a la derecha.",
  },
];
const NOMBRE = Object.fromEntries(PLATAFORMAS.map((p) => [p.id, p.nombre]));

interface ResultadoPlataforma {
  plataforma: FuentePosicion;
  modo: "real" | "simulado";
  total: number;
  encontradas: number;
  error: string | null;
}

/** Reads the requirements of freshly imported positions, a few at a time, without blocking navigation. */
function leerRequisitos(posiciones: Posicion[]) {
  const cola = posiciones.filter((p) => p.requisitosEstado === "leyendo");
  for (let i = 0; i < 4; i++)
    (async () => {
      for (let p = cola.shift(); p; p = cola.shift())
        await api(`/api/positions/${p.id}/requirements`, { method: "POST", body: new FormData() }).catch(() => {});
    })();
}

export default function Importar() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-6 pb-14 pt-5">
      <div className="flex flex-col gap-2.5">
        <Miga pasos={[{ href: "/", texto: "Posiciones" }, { texto: "Importar" }]} />
        <h1 className="text-3xl font-bold tracking-tight">Importar posiciones</h1>
        <p className="text-[15px] text-zinc-500">
          Trae tus ofertas tal como están publicadas. Claude lee cada una y saca lo que hay que validar primero en los CV.
        </p>
      </div>
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[3fr_2fr]">
        <DesdePlataforma />
        <div className="flex flex-col gap-5">
          <DesdeOferta />
          <AMano />
        </div>
      </div>
    </main>
  );
}

function DesdePlataforma() {
  const router = useRouter();
  const [cuentas, setCuentas] = useState<Partial<Record<FuentePosicion, string>>>({});
  const [buscando, setBuscando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ofertas, setOfertas] = useState<OfertaAgrupada[] | null>(null);
  const [resultados, setResultados] = useState<ResultadoPlataforma[]>([]);
  const [total, setTotal] = useState(0);
  const [elegidas, setElegidas] = useState<Set<string>>(new Set());
  const [filtro, setFiltro] = useState("");
  const [importando, setImportando] = useState(false);
  const [empresa, setEmpresa] = useState<Empresa | null>(null);

  // The platforms come from the company's sign-up: all of them start ticked.
  useEffect(() => {
    let vivo = true;
    api<{ empresa: Empresa }>("/api/company")
      .then(({ empresa: e }) => {
        if (!vivo) return;
        setEmpresa(e);
        setCuentas(
          Object.fromEntries(
            PLATAFORMAS.filter((p) => e.plataformas.includes(p.id)).map((p) => [p.id, p.ejemplo.includes("/") || p.ejemplo.includes(".") ? "" : e.nombre]),
          ),
        );
      })
      .catch(() => vivo && setEmpresa({ nombre: "", plataformas: [] }));
    return () => {
      vivo = false;
    };
  }, []);

  const suyas = empresa ? PLATAFORMAS.filter((p) => empresa.plataformas.includes(p.id)) : [];
  // Nothing chosen at sign-up (or none we can import from): offer every platform rather than a dead end.
  const mostradas = empresa && !suyas.length ? PLATAFORMAS : suyas;
  const marcadas = PLATAFORMAS.filter((p) => p.id in cuentas);
  const listas = marcadas.filter((p) => cuentas[p.id]?.trim());

  function alternarPlataforma(id: FuentePosicion) {
    setCuentas((c) => {
      const n = { ...c };
      if (id in n) delete n[id];
      else {
        // The company name usually repeats across platforms: offer the last one typed.
        const ultima = Object.values(n).reverse().find((x) => x?.trim() && !x.includes("/") && !x.includes("."));
        n[id] = ultima ?? "";
      }
      return n;
    });
  }

  async function buscar(e: React.FormEvent) {
    e.preventDefault();
    setBuscando(true);
    setError(null);
    setOfertas(null);
    try {
      const d = await api<{ ofertas: OfertaAgrupada[]; total: number; resultados: ResultadoPlataforma[] }>("/api/import", {
        method: "POST",
        json: { plataformas: listas.map((p) => ({ plataforma: p.id, cuenta: cuentas[p.id] })) },
      });
      setOfertas(d.ofertas);
      setResultados(d.resultados);
      setTotal(d.total);
      setElegidas(new Set(d.ofertas.length <= 12 ? d.ofertas.map((o) => o.externalId) : []));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBuscando(false);
    }
  }

  const visibles = useMemo(() => {
    const f = filtro.trim().toLowerCase();
    return (ofertas ?? []).filter((o) => !f || `${o.titulo} ${o.departamento ?? ""} ${o.ubicacion ?? ""}`.toLowerCase().includes(f));
  }, [ofertas, filtro]);

  async function importar() {
    setImportando(true);
    setError(null);
    try {
      const d = await api<{ posiciones: Posicion[] }>("/api/positions", {
        method: "POST",
        json: { posiciones: (ofertas ?? []).filter((o) => elegidas.has(o.externalId)) },
      });
      leerRequisitos(d.posiciones);
      router.push("/");
    } catch (e) {
      setError((e as Error).message);
      setImportando(false);
    }
  }

  const alternar = (id: string) =>
    setElegidas((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  return (
    <section aria-labelledby="plat" className={`${tarjeta} flex flex-col gap-4 p-5`}>
      <div className="flex flex-col gap-1">
        <h2 id="plat" className="text-[17px] font-bold">
          1. Tus plataformas
        </h2>
        <p className="text-[13px] text-zinc-500">
          {!empresa
            ? "Cargando las plataformas de tu empresa…"
            : suyas.length
              ? `Las que elegiste al dar de alta ${empresa.nombre}. Desmarca las que no quieras traer; si una oferta está en varias, la juntamos en una sola posición.`
              : "Al dar de alta la empresa no elegiste ninguna plataforma de la que podamos traer ofertas. Marca dónde publicas."}
        </p>
      </div>
      {!empresa && (
        <span className="inline-flex items-center gap-2 text-sm text-zinc-500">
          <Spinner /> Cargando…
        </span>
      )}
      <div role="group" aria-label="Plataformas" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {mostradas.map((p) => {
          const on = p.id in cuentas;
          return (
            <label
              key={p.id}
              className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-[10px] border px-3 text-sm font-medium ${
                on ? "border-blue-700 bg-blue-50 ring-1 ring-blue-700" : "border-stone-200 bg-white hover:border-zinc-400"
              }`}
            >
              <input type="checkbox" checked={on} onChange={() => alternarPlataforma(p.id)} className="h-4 w-4 accent-blue-700" />
              <PlatformLogo id={p.id} nombre={p.nombre} />
              {p.nombre}
            </label>
          );
        })}
      </div>

      {marcadas.length > 0 && (
        <form onSubmit={buscar} className="flex flex-col gap-3">
          {marcadas.map((p) => (
            <div key={p.id} className="flex flex-col gap-1">
              <label htmlFor={`cuenta-${p.id}`} className="text-sm font-semibold">
                Tu cuenta en {p.nombre}
              </label>
              <input
                id={`cuenta-${p.id}`}
                value={cuentas[p.id] ?? ""}
                onChange={(e) => setCuentas((c) => ({ ...c, [p.id]: e.target.value }))}
                placeholder={p.ejemplo}
                className={campo}
                autoComplete="off"
                spellCheck={false}
              />
              {p.nota && <span className="text-[13px] text-zinc-500">{p.nota}</span>}
            </div>
          ))}
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" disabled={!listas.length || buscando} className={btn2}>
              {buscando && <Spinner />} Buscar ofertas{listas.length > 1 ? ` en ${listas.length} plataformas` : ""}
            </button>
            <span className="text-[13px] text-zinc-500">Solo leemos ofertas ya publicadas. Sin contraseñas.</span>
          </div>
        </form>
      )}

      {error && <Aviso>{error}</Aviso>}

      {ofertas && (
        <div className="flex flex-col">
          <div className="flex flex-col gap-1.5 pb-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-[17px] font-bold">2. Elige cuáles traer</h2>
              <span className="text-[13px] text-zinc-500">
                {total > ofertas.length ? `Las primeras ${ofertas.length} de ${total}` : `${ofertas.length} ofertas distintas`}
              </span>
            </div>
            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
              {resultados.map((r) => (
                <li key={r.plataforma} className={r.error ? "text-red-800" : "text-zinc-600"}>
                  <span className="font-semibold">{NOMBRE[r.plataforma]}</span>:{" "}
                  {r.error ?? `${r.encontradas} ${r.encontradas === 1 ? "oferta" : "ofertas"}${r.modo === "simulado" ? " (simulado)" : ""}`}
                </li>
              ))}
            </ul>
          </div>
          {ofertas.length === 0 ? (
            <p className="py-4 text-sm text-zinc-500">No hay ofertas publicadas ahora mismo.</p>
          ) : (
            <>
              {ofertas.length > 8 && (
                <div className="flex flex-wrap items-center gap-2 pb-2">
                  <label htmlFor="filtro" className="sr-only">
                    Filtrar ofertas
                  </label>
                  <input
                    id="filtro"
                    value={filtro}
                    onChange={(e) => setFiltro(e.target.value)}
                    placeholder="Filtrar por puesto, equipo o ciudad"
                    className={`${campo} min-w-56 flex-1`}
                  />
                  <button onClick={() => setElegidas(new Set(visibles.map((o) => o.externalId)))} className={enlace}>
                    Marcar las {visibles.length}
                  </button>
                  <button onClick={() => setElegidas(new Set())} className={`${enlace} text-zinc-600`}>
                    Ninguna
                  </button>
                </div>
              )}
              <ul className="max-h-[28rem] overflow-y-auto">
                {visibles.map((o) => (
                  <li key={o.externalId}>
                    <label className="flex min-h-11 cursor-pointer items-center gap-3 border-t border-stone-100 py-2.5">
                      <input
                        type="checkbox"
                        checked={elegidas.has(o.externalId)}
                        onChange={() => alternar(o.externalId)}
                        className="h-[18px] w-[18px] shrink-0 accent-zinc-900"
                      />
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="text-[15px] font-semibold">{o.titulo}</span>
                        <span className="text-[13px] text-zinc-500">
                          {[o.departamento, o.ubicacion].filter(Boolean).join(" · ") || "Sin departamento ni ubicación"}
                          {!o.descripcion && " · sin descripción"}
                        </span>
                        {(marcadas.length > 1 || o.publicadaEn.length > 1) && (
                          <span className="text-[13px] text-zinc-600">
                            En {o.publicadaEn.map((p) => NOMBRE[p.plataforma]).join(" · ")}
                          </span>
                        )}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap items-center gap-3 border-t border-stone-100 pt-3.5">
                <button onClick={importar} disabled={!elegidas.size || importando} className={btn1}>
                  {importando && <Spinner />}
                  Importar {elegidas.size} {elegidas.size === 1 ? "posición" : "posiciones"}
                </button>
                <span className="text-[13px] text-zinc-500">Claude leerá los requisitos de cada una mientras sigues.</span>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}

function DesdeOferta() {
  const router = useRouter();
  const [texto, setTexto] = useState("");
  const [leyendo, setLeyendo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [leida, setLeida] = useState<{ oferta: OfertaLeida; documento: string; url: string | null; descripcion: string } | null>(null);
  const [guardando, setGuardando] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  async function leer(body: FormData) {
    setLeyendo(true);
    setError(null);
    setLeida(null);
    try {
      setLeida(await api("/api/posting", { method: "POST", body }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLeyendo(false);
    }
  }

  async function crear() {
    if (!leida) return;
    setGuardando(true);
    try {
      const d = await api<{ posiciones: Posicion[] }>("/api/positions", {
        method: "POST",
        json: {
          fuente: leida.url ? "enlace" : "documento",
          posiciones: [
            {
              ...leida.oferta,
              descripcion: leida.descripcion,
              url: leida.url,
              documento: leida.documento === "Texto pegado" ? null : leida.documento,
            },
          ],
        },
      });
      router.push(`/positions/${d.posiciones[0].id}`);
    } catch (e) {
      setError((e as Error).message);
      setGuardando(false);
    }
  }

  const cambiar = (c: Partial<OfertaLeida>) => setLeida((l) => (l ? { ...l, oferta: { ...l.oferta, ...c } } : l));

  return (
    <section aria-labelledby="pegar" className={`${tarjeta} flex flex-col gap-3 p-5`}>
      <h2 id="pegar" className="text-[17px] font-bold">
        ¿Una oferta suelta?
      </h2>
      <p className="text-sm text-zinc-700">
        Pega el enlace o el texto de una oferta de cualquier web, o súbela en PDF. Claude saca el puesto y lo que se
        puede comprobar en un CV; tú lo revisas antes de guardar.
      </p>
      {!leida && (
        <>
          <label htmlFor="oferta" className="text-sm font-semibold">
            Enlace o texto de la oferta
          </label>
          <textarea
            id="oferta"
            rows={5}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="https://www.infojobs.net/… o el texto completo de la oferta"
            className={campo}
          />
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => {
                const b = new FormData();
                b.append("texto", texto);
                leer(b);
              }}
              disabled={!texto.trim() || leyendo}
              className={btn2}
            >
              {leyendo && <Spinner />} Leer la oferta
            </button>
            <input
              ref={input}
              type="file"
              accept=".pdf,.txt,.md,application/pdf,text/plain"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return;
                const b = new FormData();
                b.append("fichero", f);
                leer(b);
              }}
            />
            <button onClick={() => input.current?.click()} disabled={leyendo} className={enlace}>
              o sube el PDF
            </button>
          </div>
          <span className="text-[13px] text-zinc-500">De LinkedIn, pega el texto: LinkedIn no permite que leamos sus páginas.</span>
        </>
      )}
      {error && <Aviso>{error}</Aviso>}

      {leida && (
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <label className="flex flex-col gap-1 text-[13px] font-semibold sm:col-span-3">
              Puesto
              <input value={leida.oferta.titulo} onChange={(e) => cambiar({ titulo: e.target.value })} className={campo} />
            </label>
            <label className="flex flex-col gap-1 text-[13px] font-semibold sm:col-span-2">
              Departamento
              <input value={leida.oferta.departamento ?? ""} onChange={(e) => cambiar({ departamento: e.target.value })} className={campo} />
            </label>
            <label className="flex flex-col gap-1 text-[13px] font-semibold">
              Ubicación
              <input value={leida.oferta.ubicacion ?? ""} onChange={(e) => cambiar({ ubicacion: e.target.value })} className={campo} />
            </label>
          </div>
          {leida.oferta.requisitos.length > 0 ? (
            <ul className="flex flex-col gap-1.5">
              {leida.oferta.requisitos.map((r, i) => (
                <li key={i} className="flex items-start gap-2 text-sm">
                  {r.critico ? <Chip tono="azul">Imprescindible</Chip> : <Chip tono="gris">Valorable</Chip>}
                  <span className="pt-1">{r.texto}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[13px] text-zinc-500">Sin requisitos: podrás subir más documentos desde la posición.</p>
          )}
          <div className="flex flex-wrap gap-2">
            <button onClick={crear} disabled={!leida.oferta.titulo.trim() || guardando} className={btn1}>
              {guardando && <Spinner />} Crear posición
            </button>
            <button onClick={() => setLeida(null)} className={btn2}>
              Leer otra
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

function AMano() {
  const router = useRouter();
  const [titulo, setTitulo] = useState("");
  const [departamento, setDepartamento] = useState("");
  const [ubicacion, setUbicacion] = useState("");
  const [notas, setNotas] = useState("");
  const [error, setError] = useState<string | null>(null);
  return (
    <section id="mano" aria-labelledby="mano-h" className={`${tarjeta} flex scroll-mt-6 flex-col gap-3 bg-stone-50 p-5`}>
      <h2 id="mano-h" className="text-[17px] font-bold">
        ¿No la tienes publicada?
      </h2>
      <p className="text-sm text-zinc-700">Escribe el puesto y, si quieres, lo que buscas con tus palabras: Claude saca de ahí qué validar primero.</p>
      <form
        className="flex flex-col gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            const d = await api<{ posiciones: Posicion[] }>("/api/positions", {
              method: "POST",
              json: { fuente: "manual", posiciones: [{ titulo, departamento, ubicacion, descripcion: notas }] },
            });
            leerRequisitos(d.posiciones);
            router.push(`/positions/${d.posiciones[0].id}`);
          } catch (err) {
            setError((err as Error).message);
          }
        }}
      >
        <label htmlFor="m-titulo" className="sr-only">
          Puesto
        </label>
        <input id="m-titulo" value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Puesto, p. ej. Data engineer" className={campo} />
        <div className="flex gap-2">
          <label htmlFor="m-dep" className="sr-only">
            Departamento
          </label>
          <input id="m-dep" value={departamento} onChange={(e) => setDepartamento(e.target.value)} placeholder="Departamento" className={campo} />
          <label htmlFor="m-ubi" className="sr-only">
            Ubicación
          </label>
          <input id="m-ubi" value={ubicacion} onChange={(e) => setUbicacion(e.target.value)} placeholder="Ubicación" className={campo} />
        </div>
        <label htmlFor="m-notas" className="sr-only">
          Qué buscas
        </label>
        <textarea
          id="m-notas"
          value={notas}
          onChange={(e) => setNotas(e.target.value)}
          rows={3}
          placeholder="Qué buscas: experiencia, sector, lo que te preocupa… (opcional)"
          className={`${campo} min-h-0 py-2.5 text-sm`}
        />
        {error && <Aviso>{error}</Aviso>}
        <button type="submit" disabled={!titulo.trim()} className={`${btn2} self-start`}>
          Crear a mano
        </button>
      </form>
      <Link href="/" className={`${enlace} self-start text-zinc-600`}>
        Cancelar
      </Link>
    </section>
  );
}

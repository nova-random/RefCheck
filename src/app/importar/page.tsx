"use client";
// Bring positions in: from a public job board (no key), from a posting or hiring document read by Claude,
// or by hand. Imported postings get their requirements read right after, in the background.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { Aviso, btn1, btn2, Chip, campo, enlace, Miga, Spinner, tarjeta } from "@/components/ui";
import { api } from "@/lib/cliente";
import type { FuentePosicion, OfertaImportada, OfertaLeida, Posicion } from "@/lib/posiciones";

const PLATAFORMAS: { id: FuentePosicion; nombre: string; ejemplo: string }[] = [
  { id: "personio", nombre: "Personio", ejemplo: "tuempresa.jobs.personio.de" },
  { id: "greenhouse", nombre: "Greenhouse", ejemplo: "boards.greenhouse.io/tuempresa" },
  { id: "lever", nombre: "Lever", ejemplo: "jobs.lever.co/tuempresa" },
  { id: "ashby", nombre: "Ashby", ejemplo: "jobs.ashbyhq.com/tuempresa" },
  { id: "workable", nombre: "Workable", ejemplo: "apply.workable.com/tuempresa" },
  { id: "smartrecruiters", nombre: "SmartRecruiters", ejemplo: "jobs.smartrecruiters.com/TuEmpresa" },
  { id: "recruitee", nombre: "Recruitee", ejemplo: "tuempresa.recruitee.com" },
];

/** Reads the requirements of freshly imported positions, a few at a time, without blocking navigation. */
function leerRequisitos(posiciones: Posicion[]) {
  const cola = posiciones.filter((p) => p.requisitosEstado === "leyendo");
  for (let i = 0; i < 4; i++)
    (async () => {
      for (let p = cola.shift(); p; p = cola.shift())
        await api(`/api/posiciones/${p.id}/requisitos`, { method: "POST", body: new FormData() }).catch(() => {});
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
  const [plataforma, setPlataforma] = useState(PLATAFORMAS[0]);
  const [cuenta, setCuenta] = useState("");
  const [buscando, setBuscando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ofertas, setOfertas] = useState<OfertaImportada[] | null>(null);
  const [total, setTotal] = useState(0);
  const [elegidas, setElegidas] = useState<Set<string>>(new Set());
  const [filtro, setFiltro] = useState("");
  const [importando, setImportando] = useState(false);

  async function buscar(e: React.FormEvent) {
    e.preventDefault();
    setBuscando(true);
    setError(null);
    setOfertas(null);
    try {
      const d = await api<{ ofertas: OfertaImportada[]; total: number }>(
        `/api/importar?plataforma=${plataforma.id}&cuenta=${encodeURIComponent(cuenta)}`,
      );
      setOfertas(d.ofertas);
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
      const elegidasLista = (ofertas ?? []).filter((o) => elegidas.has(o.externalId));
      const d = await api<{ posiciones: Posicion[] }>("/api/posiciones", {
        method: "POST",
        json: { fuente: plataforma.id, posiciones: elegidasLista },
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
      <h2 id="plat" className="text-[17px] font-bold">
        1. ¿Dónde publicas tus ofertas?
      </h2>
      <div role="radiogroup" aria-label="Plataforma" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {PLATAFORMAS.map((p) => (
          <label
            key={p.id}
            className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-[10px] border px-3 text-sm font-medium ${
              plataforma.id === p.id ? "border-blue-700 bg-blue-50 ring-1 ring-blue-700" : "border-stone-200 bg-white hover:border-zinc-400"
            }`}
          >
            <input
              type="radio"
              name="plataforma"
              checked={plataforma.id === p.id}
              onChange={() => {
                setPlataforma(p);
                setOfertas(null);
                setError(null);
              }}
              className="accent-blue-700"
            />
            {p.nombre}
          </label>
        ))}
      </div>

      <form onSubmit={buscar} className="flex flex-col gap-1.5">
        <label htmlFor="cuenta" className="text-sm font-semibold">
          Tu página de empleo en {plataforma.nombre}
        </label>
        <div className="flex flex-wrap gap-2">
          <input
            id="cuenta"
            value={cuenta}
            onChange={(e) => setCuenta(e.target.value)}
            placeholder={plataforma.ejemplo}
            className={`${campo} min-w-60 flex-1`}
            autoComplete="off"
            spellCheck={false}
          />
          <button type="submit" disabled={!cuenta.trim() || buscando} className={btn2}>
            {buscando && <Spinner />} Buscar ofertas
          </button>
        </div>
        <span className="text-[13px] text-zinc-500">Solo leemos las ofertas que ya son públicas. No hace falta clave ni contraseña.</span>
      </form>

      {error && <Aviso>{error}</Aviso>}

      {ofertas && (
        <div className="flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-2">
            <h2 className="text-[17px] font-bold">2. Elige cuáles traer</h2>
            <span className="text-[13px] text-zinc-500">
              {total > ofertas.length ? `Las primeras ${ofertas.length} de ${total}` : `${ofertas.length} ofertas abiertas`}
            </span>
          </div>
          {ofertas.length === 0 ? (
            <p className="py-4 text-sm text-zinc-500">Esta página de empleo no tiene ofertas publicadas ahora mismo.</p>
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
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="text-[15px] font-semibold">{o.titulo}</span>
                        <span className="text-[13px] text-zinc-500">
                          {[o.departamento, o.ubicacion].filter(Boolean).join(" · ") || "Sin departamento ni ubicación"}
                          {!o.descripcion && " · sin descripción"}
                        </span>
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
      setLeida(await api("/api/oferta", { method: "POST", body }));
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
      const d = await api<{ posiciones: Posicion[] }>("/api/posiciones", {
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
      router.push(`/posiciones/${d.posiciones[0].id}`);
    } catch (e) {
      setError((e as Error).message);
      setGuardando(false);
    }
  }

  const cambiar = (c: Partial<OfertaLeida>) => setLeida((l) => (l ? { ...l, oferta: { ...l.oferta, ...c } } : l));

  return (
    <section aria-labelledby="pegar" className={`${tarjeta} flex flex-col gap-3 p-5`}>
      <h2 id="pegar" className="text-[17px] font-bold">
        ¿Tu oferta está en InfoJobs, LinkedIn o tu web?
      </h2>
      <p className="text-sm text-zinc-700">
        Pega el enlace o el texto, o sube la oferta en PDF. Claude saca el puesto y lo que se puede comprobar en un CV;
        tú lo revisas antes de guardar.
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
  const [error, setError] = useState<string | null>(null);
  return (
    <section id="mano" aria-labelledby="mano-h" className={`${tarjeta} flex scroll-mt-6 flex-col gap-3 bg-stone-50 p-5`}>
      <h2 id="mano-h" className="text-[17px] font-bold">
        ¿No la tienes publicada?
      </h2>
      <p className="text-sm text-zinc-700">Escribe el puesto y listo. Luego puedes subir la descripción o un scorecard para priorizar.</p>
      <form
        className="flex flex-col gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            const d = await api<{ posiciones: Posicion[] }>("/api/posiciones", {
              method: "POST",
              json: { fuente: "manual", posiciones: [{ titulo, departamento, ubicacion }] },
            });
            router.push(`/posiciones/${d.posiciones[0].id}`);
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

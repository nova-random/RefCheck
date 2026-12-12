"use client";
// Bring positions in: from a public job board (no key), from a posting or hiring document read by Claude,
// or by hand. Imported postings get their requirements read right after, in the background.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { PlatformLogo } from "@/components/PlatformLogo";
import { Aviso, btn1, btn2, campo, enlace, Etiqueta, Miga, Spinner, tarjeta } from "@/components/ui";
import { api } from "@/lib/client";
import type { Empresa } from "@/lib/company";
import type { FuentePosicion, OfertaAgrupada, OfertaLeida, Posicion } from "@/lib/positions";

const PLATAFORMAS: { id: FuentePosicion; nombre: string; ejemplo: string; nota?: string }[] = [
  { id: "personio", nombre: "Personio", ejemplo: "yourcompany.jobs.personio.de" },
  { id: "greenhouse", nombre: "Greenhouse", ejemplo: "boards.greenhouse.io/yourcompany" },
  { id: "lever", nombre: "Lever", ejemplo: "jobs.lever.co/yourcompany" },
  { id: "ashby", nombre: "Ashby", ejemplo: "jobs.ashbyhq.com/yourcompany" },
  { id: "workable", nombre: "Workable", ejemplo: "apply.workable.com/yourcompany" },
  { id: "smartrecruiters", nombre: "SmartRecruiters", ejemplo: "jobs.smartrecruiters.com/YourCompany" },
  { id: "recruitee", nombre: "Recruitee", ejemplo: "yourcompany.recruitee.com" },
  {
    id: "infojobs",
    nombre: "InfoJobs",
    ejemplo: "Your company name, or yourcompany.ofertas-trabajo.infojobs.net",
    nota: "We read the postings your company has published on InfoJobs. Use the name exactly as it appears there, or your company page address.",
  },
  {
    id: "linkedin",
    nombre: "LinkedIn",
    ejemplo: "linkedin.com/company/yourcompany",
    nota: "We read the postings on your public LinkedIn company page. It can take up to a minute.",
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
        <Miga pasos={[{ href: "/positions", texto: "My jobs" }, { texto: "Import" }]} />
        <h1 className="text-[40px] max-sm:text-[30px] font-semibold tracking-[-0.022em] leading-[1.08]">Import jobs</h1>
        <p className="text-[15px] text-muted">
          Bring in your postings as they are published. Claude reads each one and works out what to validate first in the CVs.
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
        // One platform at a time: the first of the company's (or of all, if it chose none) starts selected.
        const primera = PLATAFORMAS.find((p) => e.plataformas.includes(p.id)) ?? PLATAFORMAS[0];
        setCuentas({ [primera.id]: primera.ejemplo.includes("/") || primera.ejemplo.includes(".") ? "" : e.nombre });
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

  /** The dropdown: one platform at a time. */
  function elegirPlataforma(id: FuentePosicion) {
    setCuentas({ [id]: "" });
  }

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
      router.push("/positions");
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
        <h2 id="plat" className="text-[17px] font-semibold">
          Bring them from a platform
        </h2>
        <p className="text-[13px] text-muted">
          {!empresa
            ? "Loading your company's platforms…"
            : suyas.length
              ? "Pick the platform and tell us your account there. We read the jobs you have published."
              : "Pick where you publish and tell us your account there. We read the jobs you have published."}
        </p>
      </div>
      {!empresa && (
        <span className="inline-flex items-center gap-2 text-sm text-muted">
          <Spinner /> Loading…
        </span>
      )}
      {mostradas.length > 0 && (
        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-semibold">Where is the job published?</span>
          <span className="flex items-center gap-2.5">
            {marcadas[0] && <PlatformLogo id={marcadas[0].id} nombre={marcadas[0].nombre} />}
            <select
              value={marcadas[0]?.id ?? ""}
              onChange={(e) => elegirPlataforma(e.target.value as FuentePosicion)}
              className={`${campo} max-w-xs appearance-auto`}
            >
              {mostradas.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombre}
                </option>
              ))}
            </select>
          </span>
        </label>
      )}

      {marcadas.length > 0 && (
        <form onSubmit={buscar} className="flex flex-col gap-3">
          {marcadas.map((p) => (
            <div key={p.id} className="flex flex-col gap-1">
              <label htmlFor={`cuenta-${p.id}`} className="text-sm font-semibold">
                Your account on {p.nombre}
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
              {p.nota && <span className="text-[13px] text-muted">{p.nota}</span>}
            </div>
          ))}
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" disabled={!listas.length || buscando} className={btn2}>
              {buscando && <Spinner />} Find postings{listas.length > 1 ? ` on ${listas.length} platforms` : ""}
            </button>
            <span className="text-[13px] text-muted">We only read postings that are already published. No passwords.</span>
          </div>
        </form>
      )}

      {error && <Aviso>{error}</Aviso>}

      {ofertas && (
        <div className="flex flex-col">
          <div className="flex flex-col gap-1.5 pb-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-[17px] font-semibold"> Choose which to bring in</h2>
              <span className="text-[13px] text-muted">
                {total > ofertas.length ? `The first ${ofertas.length} of ${total}` : `${ofertas.length} distinct postings`}
              </span>
            </div>
            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
              {resultados.map((r) => (
                <li key={r.plataforma} className={r.error ? "text-risk" : "text-muted"}>
                  <span className="font-semibold">{NOMBRE[r.plataforma]}</span>:{" "}
                  {r.error ?? `${r.encontradas} ${r.encontradas === 1 ? "posting" : "postings"}${r.modo === "simulado" ? " (simulated)" : ""}`}
                </li>
              ))}
            </ul>
          </div>
          {ofertas.length === 0 ? (
            <p className="py-4 text-sm text-muted">No postings are published right now.</p>
          ) : (
            <>
              {ofertas.length > 8 && (
                <div className="flex flex-wrap items-center gap-2 pb-2">
                  <label htmlFor="filtro" className="sr-only">
                    Filter postings
                  </label>
                  <input
                    id="filtro"
                    value={filtro}
                    onChange={(e) => setFiltro(e.target.value)}
                    placeholder="Filter by role, team or city"
                    className={`${campo} min-w-56 flex-1`}
                  />
                  <button onClick={() => setElegidas(new Set(visibles.map((o) => o.externalId)))} className={enlace}>
                    Select all {visibles.length}
                  </button>
                  <button onClick={() => setElegidas(new Set())} className={`${enlace} text-muted`}>
                    None
                  </button>
                </div>
              )}
              <ul className="max-h-[28rem] overflow-y-auto">
                {visibles.map((o) => (
                  <li key={o.externalId}>
                    <label className="flex min-h-11 cursor-pointer items-center gap-3 border-t border-rule py-2.5">
                      <input
                        type="checkbox"
                        checked={elegidas.has(o.externalId)}
                        onChange={() => alternar(o.externalId)}
                        className="h-[18px] w-[18px] shrink-0"
                      />
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="text-[15px] font-semibold">{o.titulo}</span>
                        <span className="text-[13px] text-muted">
                          {[o.departamento, o.ubicacion].filter(Boolean).join(" · ") || "No department or location"}
                          {!o.descripcion && " · no description"}
                        </span>
                        {(marcadas.length > 1 || o.publicadaEn.length > 1) && (
                          <span className="text-[13px] text-muted">
                            On {o.publicadaEn.map((p) => NOMBRE[p.plataforma]).join(" · ")}
                          </span>
                        )}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap items-center gap-3 border-t border-rule pt-3.5">
                <button onClick={importar} disabled={!elegidas.size || importando} className={btn1}>
                  {importando && <Spinner />}
                  Import {elegidas.size} {elegidas.size === 1 ? "position" : "positions"}
                </button>
                <span className="text-[13px] text-muted">Claude will read the requirements of each one while you carry on.</span>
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
              documento: leida.documento === "Texto pegado" || leida.documento === "Pasted text" ? null : leida.documento,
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
      <h2 id="pegar" className="text-[17px] font-semibold">
        Just one posting?
      </h2>
      <p className="text-sm text-ink">
        Paste the link or text of a posting from any site, or upload it as a PDF. Claude pulls out the role and what
        can be checked in a CV. You review it before saving.
      </p>
      {!leida && (
        <>
          <label htmlFor="oferta" className="text-sm font-semibold">
            Posting link or text
          </label>
          <textarea
            id="oferta"
            rows={5}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="https://www.infojobs.net/… or the full text of the posting"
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
              {leyendo && <Spinner />} Read the posting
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
              or upload the PDF
            </button>
          </div>
          <span className="text-[13px] text-muted">For LinkedIn, paste the text. LinkedIn does not let us read its pages.</span>
        </>
      )}
      {error && <Aviso>{error}</Aviso>}

      {leida && (
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <label className="flex flex-col gap-1 text-[13px] font-semibold sm:col-span-3">
              Role
              <input value={leida.oferta.titulo} onChange={(e) => cambiar({ titulo: e.target.value })} className={campo} />
            </label>
            <label className="flex flex-col gap-1 text-[13px] font-semibold sm:col-span-2">
              Department
              <input value={leida.oferta.departamento ?? ""} onChange={(e) => cambiar({ departamento: e.target.value })} className={campo} />
            </label>
            <label className="flex flex-col gap-1 text-[13px] font-semibold">
              Location
              <input value={leida.oferta.ubicacion ?? ""} onChange={(e) => cambiar({ ubicacion: e.target.value })} className={campo} />
            </label>
          </div>
          {leida.oferta.requisitos.length > 0 ? (
            <ul className="flex flex-col gap-1.5">
              {leida.oferta.requisitos.map((r, i) => (
                <li key={i} className="flex items-start gap-2 text-sm">
                  {r.critico ? <Etiqueta fuerte>Must-have</Etiqueta> : <Etiqueta>Nice-to-have</Etiqueta>}
                  <span className="pt-1">{r.texto}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[13px] text-muted">No requirements yet. You can upload more documents from the position.</p>
          )}
          <div className="flex flex-wrap gap-2">
            <button onClick={crear} disabled={!leida.oferta.titulo.trim() || guardando} className={btn1}>
              {guardando && <Spinner />} Create position
            </button>
            <button onClick={() => setLeida(null)} className={btn2}>
              Read another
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
    <section id="mano" aria-labelledby="mano-h" className={`${tarjeta} flex scroll-mt-6 flex-col gap-3 bg-paper p-5`}>
      <h2 id="mano-h" className="text-[17px] font-semibold">
        Not published yet?
      </h2>
      <p className="text-sm text-ink">Type the role and, if you like, what you are looking for in your own words. Claude works out what to validate first.</p>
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
          Role
        </label>
        <input id="m-titulo" value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Role, e.g. Data engineer" className={campo} />
        <div className="flex gap-2">
          <label htmlFor="m-dep" className="sr-only">
            Department
          </label>
          <input id="m-dep" value={departamento} onChange={(e) => setDepartamento(e.target.value)} placeholder="Department" className={campo} />
          <label htmlFor="m-ubi" className="sr-only">
            Location
          </label>
          <input id="m-ubi" value={ubicacion} onChange={(e) => setUbicacion(e.target.value)} placeholder="Location" className={campo} />
        </div>
        <label htmlFor="m-notas" className="sr-only">
          What you are looking for
        </label>
        <textarea
          id="m-notas"
          value={notas}
          onChange={(e) => setNotas(e.target.value)}
          rows={3}
          placeholder="What you are looking for: experience, industry, what worries you… (optional)"
          className={`${campo} min-h-0 py-2.5 text-sm`}
        />
        {error && <Aviso>{error}</Aviso>}
        <button type="submit" disabled={!titulo.trim()} className={`${btn2} self-start`}>
          Create manually
        </button>
      </form>
      <Link href="/positions" className={`${enlace} self-start text-muted`}>
        Cancel
      </Link>
    </section>
  );
}

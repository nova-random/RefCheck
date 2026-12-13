"use client";
// Bring positions in, one tab per way: from a posting read by Claude (the first tab), from a public job board (no key), or by
// hand with a rich text description. Imported postings get their requirements read right after, in the background.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useEffect, useMemo, useRef, useState } from "react";
import { PlatformLogo } from "@/components/PlatformLogo";
import { RichText } from "@/components/RichText";
import { Aviso, btn1, btn2, campo, enlace, Miga, Spinner, tarjeta } from "@/components/ui";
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
  /** When it was read, if it comes from an earlier read of the same account. */
  guardada?: string;
}

/** "2 hours ago", for a read that was kept. */
function hace(iso: string): string {
  const min = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000));
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} ${h === 1 ? "hour" : "hours"} ago`;
  const d = Math.round(h / 24);
  return `${d} ${d === 1 ? "day" : "days"} ago`;
}

interface Encontradas {
  ofertas: OfertaAgrupada[];
  total: number;
  resultados: ResultadoPlataforma[];
}

/**
 * The postings published on those accounts. A read that was kept answers at once; it still takes 3 to 4
 * seconds, so the list does not just flash in.
 */
async function buscarOfertas(plataformas: { plataforma: FuentePosicion; cuenta?: string }[], releer: boolean): Promise<Encontradas> {
  const inicio = Date.now();
  const d = await api<Encontradas>("/api/import", { method: "POST", json: { plataformas, releer } });
  if (d.resultados.some((r) => r.guardada)) {
    const falta = 3000 + Math.random() * 1000 - (Date.now() - inicio);
    if (falta > 0) await new Promise((r) => setTimeout(r, falta));
  }
  return d;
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

type Leida = { oferta: OfertaLeida; documento: string; url: string | null; descripcion: string };

type Via = "plataforma" | "oferta" | "mano";
const VIAS: { id: Via; texto: string; ayuda: string }[] = [
  { id: "oferta", texto: "Upload a posting", ayuda: "One posting, as a PDF, a link or its text" },
  { id: "plataforma", texto: "From a platform", ayuda: "The jobs on your job board or ATS" },
  { id: "mano", texto: "Write it yourself", ayuda: "A job that is not published yet" },
];

export default function Importar() {
  const [via, setVia] = useState<Via>("oferta");
  // A posting Claude has read takes the whole page while the recruiter reviews it.
  const [leida, setLeida] = useState<Leida | null>(null);
  const botones = useRef<(HTMLButtonElement | null)[]>([]);
  const router = useRouter();
  // Next keeps this page's state when you leave it (cacheComponents), so after a job is created it has to
  // be cleared by hand: otherwise coming back shows the job just added, still saving.
  const [vuelta, setVuelta] = useState(0);
  /** Opens the job that was just created and leaves this page clean, both in the same transition so the empty form never shows on the way out. */
  function alCrear(ruta: string) {
    startTransition(() => {
      setLeida(null);
      setVia("oferta");
      setVuelta((v) => v + 1);
      router.push(ruta);
    });
  }

  /** Arrow keys move between tabs, as in any tab list. */
  function teclas(e: React.KeyboardEvent, i: number) {
    const sig = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? VIAS.length - 1 : null;
    if (sig === null) return;
    e.preventDefault();
    const k = (sig + VIAS.length) % VIAS.length;
    setVia(VIAS[k].id);
    botones.current[k]?.focus();
  }

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-6 pb-14 pt-5">
      <div className="flex flex-col gap-2.5">
        <Miga pasos={[{ href: "/positions", texto: "My jobs" }, { texto: "Import" }]} />
        <h1 className="text-[40px] max-sm:text-[30px] font-semibold tracking-[-0.022em] leading-[1.08]">{leida ? "Review the posting" : "Add jobs"}</h1>
        <p className="text-[15px] text-muted">
          {leida
            ? "This is what Claude read. Fix anything it got wrong, then create the position."
            : "Bring in your jobs however you have them. Claude reads each one and works out what to validate first in the CVs."}
        </p>
      </div>
      {leida ? (
        <Revision leida={leida} setLeida={setLeida} alCrear={alCrear} />
      ) : (
        <div key={vuelta} className="flex flex-col gap-5">
          <div role="tablist" aria-label="How to add the job" className="grid grid-cols-1 border-b border-rule sm:grid-cols-3">
            {VIAS.map((v, i) => {
              const activa = via === v.id;
              return (
                <button
                  key={v.id}
                  ref={(el) => {
                    botones.current[i] = el;
                  }}
                  role="tab"
                  id={`tab-${v.id}`}
                  aria-selected={activa}
                  aria-controls={`panel-${v.id}`}
                  tabIndex={activa ? 0 : -1}
                  onClick={() => setVia(v.id)}
                  onKeyDown={(e) => teclas(e, i)}
                  className={`-mb-px flex flex-col items-start gap-0.5 border-b-2 px-1 pb-3 pt-1 text-left transition-colors duration-[120ms] ease-out sm:px-0 sm:pr-4 ${
                    activa ? "border-ink" : "border-transparent hover:border-control-border"
                  }`}
                >
                  <span className={`text-base ${activa ? "font-bold text-ink" : "font-semibold text-muted"}`}>{v.texto}</span>
                  <span className="text-[13px] text-muted">{v.ayuda}</span>
                </button>
              );
            })}
          </div>
          {/* All three stay mounted, so switching tabs keeps what was typed. */}
          <div role="tabpanel" id="panel-oferta" aria-labelledby="tab-oferta" hidden={via !== "oferta"}>
            <DesdeOferta onLeida={setLeida} />
          </div>
          <div role="tabpanel" id="panel-plataforma" aria-labelledby="tab-plataforma" hidden={via !== "plataforma"}>
            <DesdePlataforma alCrear={alCrear} />
          </div>
          <div role="tabpanel" id="panel-mano" aria-labelledby="tab-mano" hidden={via !== "mano"}>
            <AMano alCrear={alCrear} />
          </div>
        </div>
      )}
    </main>
  );
}

function DesdePlataforma({ alCrear }: { alCrear: (ruta: string) => void }) {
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
        // One platform at a time. LinkedIn starts selected when the company has it (or chose none, so all are
        // offered); otherwise, the first of the company's.
        const suyas = PLATAFORMAS.filter((p) => e.plataformas.includes(p.id));
        const ofrecidas = suyas.length ? suyas : PLATAFORMAS;
        const primera = ofrecidas.find((p) => p.id === "linkedin") ?? ofrecidas[0];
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

  async function buscar(e?: React.FormEvent, releer = false) {
    e?.preventDefault();
    setBuscando(true);
    setError(null);
    setOfertas(null);
    try {
      const d = await buscarOfertas(
        listas.map((p) => ({ plataforma: p.id, cuenta: cuentas[p.id] })),
        releer,
      );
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
      alCrear("/positions");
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
    <section aria-label="From a platform" className={`${tarjeta} flex flex-col gap-4 p-6`}>
      <div className="flex flex-col gap-1">
        <p className="text-sm text-ink">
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
              className={`${campo} max-w-xs`}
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
              <h2 className="text-[17px] font-bold">Choose which to bring in</h2>
              <span className="text-[13px] text-muted">
                {total > ofertas.length ? `The first ${ofertas.length} of ${total}` : `${ofertas.length} distinct postings`}
              </span>
            </div>
            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
              {resultados.map((r) => (
                <li key={r.plataforma} className={r.error ? "text-risk" : "text-muted"}>
                  <span className="font-semibold">{NOMBRE[r.plataforma]}</span>:{" "}
                  {r.error ?? `${r.encontradas} ${r.encontradas === 1 ? "posting" : "postings"}`}
                  {r.guardada && !r.error ? `, read ${hace(r.guardada)}` : ""}
                </li>
              ))}
              {resultados.some((r) => r.guardada) && (
                <li>
                  <button type="button" onClick={() => buscar(undefined, true)} className={enlace}>
                    Read again
                  </button>
                </li>
              )}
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

function DesdeOferta({ onLeida }: { onLeida: (l: Leida) => void }) {
  const [texto, setTexto] = useState("");
  const [leyendo, setLeyendo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [encima, setEncima] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  async function leer(body: FormData, que: string) {
    setLeyendo(que);
    setError(null);
    try {
      onLeida(await api<Leida>("/api/posting", { method: "POST", body }));
    } catch (e) {
      setError((e as Error).message);
      setLeyendo(null);
    }
  }

  function leerFichero(f: File | undefined) {
    if (!f) return;
    const b = new FormData();
    b.append("fichero", f);
    leer(b, f.name);
  }

  return (
    <section aria-label="Upload a posting" className={`${tarjeta} flex flex-col gap-3 p-6`}>
      <p className="text-sm text-ink">
        Upload it as a PDF, or paste its link or text from any site. Claude pulls out the role and what can be checked in
        a CV. You review it before saving.
      </p>
      {leyendo ? (
        <p role="status" className="flex min-h-40 items-center justify-center gap-2 rounded-control border border-rule bg-paper px-4 text-sm">
          <Spinner />
          <span>
            Claude is reading <span className="font-semibold">{leyendo}</span>…
          </span>
        </p>
      ) : (
        <>
          <button
            type="button"
            onClick={() => input.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setEncima(true);
            }}
            onDragLeave={() => setEncima(false)}
            onDrop={(e) => {
              e.preventDefault();
              setEncima(false);
              leerFichero(e.dataTransfer.files?.[0]);
            }}
            className={`flex min-h-40 flex-col items-center justify-center gap-1 rounded-control border border-dashed px-4 text-center transition-colors duration-[120ms] ease-out ${
              encima ? "border-accent bg-accent-tint" : "border-control-border bg-paper hover:bg-none-tint"
            }`}
          >
            <span className="text-[15px] font-semibold">Drop the PDF here</span>
            <span className="text-[13px] text-muted">
              or <span className="font-medium text-accent">choose a file</span> · PDF or text
            </span>
          </button>
          <input
            ref={input}
            type="file"
            accept=".pdf,.txt,.md,application/pdf,text/plain"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              leerFichero(f);
            }}
          />
          <label htmlFor="oferta" className="pt-1 text-[13px] font-semibold">
            Or paste the link or text
          </label>
          <textarea
            id="oferta"
            rows={3}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="https://www.infojobs.net/… or the full text of the posting"
            className={campo}
          />
          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => {
                const b = new FormData();
                b.append("texto", texto);
                leer(b, "the posting");
              }}
              disabled={!texto.trim()}
              className={btn2}
            >
              Read the posting
            </button>
            <span className="text-[13px] text-muted">For LinkedIn, paste the text: LinkedIn does not let us read its pages.</span>
          </div>
        </>
      )}
      {error && <Aviso>{error}</Aviso>}
    </section>
  );
}

/** The posting as Claude read it, for the recruiter to correct before it becomes a position. */
function Revision({ leida, setLeida, alCrear }: { leida: Leida; setLeida: (l: Leida | null) => void; alCrear: (ruta: string) => void }) {
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { oferta } = leida;
  const cambiar = (c: Partial<OfertaLeida>) => setLeida({ ...leida, oferta: { ...oferta, ...c } });
  const reqs = oferta.requisitos.map((r, i) => ({ r, i }));
  const imprescindibles = reqs.filter((x) => x.r.critico);
  const deseables = reqs.filter((x) => !x.r.critico);
  const alternar = (i: number) =>
    cambiar({ requisitos: oferta.requisitos.map((r, j) => (j === i ? { ...r, critico: !r.critico } : r)) });
  const quitar = (i: number) => cambiar({ requisitos: oferta.requisitos.filter((_, j) => j !== i) });
  const origen = leida.url ?? (leida.documento === "Texto pegado" || leida.documento === "Pasted text" ? null : leida.documento);

  async function crear() {
    setGuardando(true);
    setError(null);
    try {
      const d = await api<{ posiciones: Posicion[] }>("/api/positions", {
        method: "POST",
        json: {
          fuente: leida.url ? "enlace" : "documento",
          posiciones: [
            {
              ...oferta,
              descripcion: leida.descripcion,
              url: leida.url,
              documento: leida.url || !origen ? null : leida.documento,
            },
          ],
        },
      });
      alCrear(`/positions/${d.posiciones[0].id}`);
    } catch (e) {
      setError((e as Error).message);
      setGuardando(false);
    }
  }

  const grupo = (titulo: string, xs: typeof reqs, critico: boolean) => (
    <div className="flex flex-col">
      <h3 className="flex items-baseline gap-2 border-b border-ink pb-2 text-[15px] font-bold">
        {titulo} <span className="font-mono text-[13px] font-normal text-muted tabular-nums">{xs.length}</span>
      </h3>
      {xs.length ? (
        <ul>
          {xs.map(({ r, i }) => (
            <li key={i} className="flex flex-wrap items-start gap-x-3 gap-y-1 border-b border-rule py-3">
              <span
                aria-hidden
                className={`mt-[7px] h-[9px] w-[9px] shrink-0 rounded-[1px] ${critico ? "bg-ink" : "border-[1.5px] border-ink"}`}
              />
              <span className="min-w-0 flex-1 text-[15px] leading-snug">
                {r.texto}
                {r.anos_minimos ? <span className="ml-2 font-mono text-[13px] text-muted tabular-nums">{r.anos_minimos}+ yrs</span> : null}
              </span>
              <span className="flex shrink-0 gap-3 pl-6 text-[13px]">
                <button onClick={() => alternar(i)} className="font-medium text-accent hover:underline">
                  {critico ? "Make nice to have" : "Make must have"}
                </button>
                <button onClick={() => quitar(i)} className="text-muted hover:text-ink hover:underline" aria-label={`Remove: ${r.texto}`}>
                  Remove
                </button>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="border-b border-rule py-3 text-[13px] text-muted">
          {critico ? "None. Without a must have, every CV line weighs the same." : "None."}
        </p>
      )}
    </div>
  );

  return (
    <section aria-label="The posting Claude read" className={`${tarjeta} flex flex-col`}>
      <div className="flex flex-col gap-4 p-6">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr]">
          <label className="flex flex-col gap-1.5 text-[13px] font-semibold sm:col-span-2 lg:col-span-1">
            Role
            <input
              value={oferta.titulo}
              onChange={(e) => cambiar({ titulo: e.target.value })}
              className={`${campo} text-[17px] font-semibold`}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
            Department
            <input value={oferta.departamento ?? ""} onChange={(e) => cambiar({ departamento: e.target.value })} className={campo} />
          </label>
          <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
            Location
            <input value={oferta.ubicacion ?? ""} onChange={(e) => cambiar({ ubicacion: e.target.value })} className={campo} />
          </label>
        </div>
        {(oferta.resumen || origen) && (
          <p className="max-w-[75ch] text-sm leading-relaxed text-ink">
            {oferta.resumen}
            {origen && (
              <span className="text-[13px] text-muted">
                {oferta.resumen ? " · " : ""}Read from <span className="font-mono text-ink">{origen}</span>
              </span>
            )}
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 border-t border-rule lg:grid-cols-[3fr_2fr]">
        <div className="flex flex-col gap-6 p-6">
          <div className="flex flex-col gap-1">
            <h2 className="text-lg font-bold tracking-[-0.01em]">What it asks for</h2>
            <p className="text-[13px] text-muted">Must haves decide which CV lines get checked first. Move or remove any Claude got wrong.</p>
          </div>
          {grupo("Must have", imprescindibles, true)}
          {grupo("Nice to have", deseables, false)}
        </div>
        <div className="flex flex-col gap-3 border-t border-rule bg-paper p-6 lg:border-l lg:border-t-0">
          <h2 className="text-lg font-bold tracking-[-0.01em]">What to validate first</h2>
          <label htmlFor="enfoque" className="text-[13px] text-muted">
            In every CV for this job, this is checked before anything else. Claude wrote it from the must haves; put it in
            your own words if you like.
          </label>
          <textarea
            id="enfoque"
            rows={5}
            value={oferta.enfoque ?? ""}
            onChange={(e) => cambiar({ enfoque: e.target.value })}
            placeholder="E.g. that they really led a team, not just worked in one"
            className={`${campo} text-[15px] leading-relaxed`}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t border-rule px-6 py-4">
        <button onClick={crear} disabled={!oferta.titulo.trim() || guardando} className={btn1}>
          {guardando && <Spinner />} Create position
        </button>
        <button onClick={() => setLeida(null)} disabled={guardando} className={btn2}>
          Read another posting
        </button>
        {error && <Aviso>{error}</Aviso>}
      </div>
    </section>
  );
}

function AMano({ alCrear }: { alCrear: (ruta: string) => void }) {
  const [titulo, setTitulo] = useState("");
  const [departamento, setDepartamento] = useState("");
  const [ubicacion, setUbicacion] = useState("");
  const [notas, setNotas] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <section aria-label="Write it yourself" className={`${tarjeta} flex flex-col gap-4 p-6`}>
      <p className="text-sm text-ink">
        Type the role and, if you like, what you are looking for in your own words. Claude reads it and works out what to
        validate first.
      </p>
      <form
        className="flex flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setGuardando(true);
          setError(null);
          try {
            const d = await api<{ posiciones: Posicion[] }>("/api/positions", {
              method: "POST",
              json: { fuente: "manual", posiciones: [{ titulo, departamento, ubicacion, descripcion: notas }] },
            });
            leerRequisitos(d.posiciones);
            alCrear(`/positions/${d.posiciones[0].id}`);
          } catch (err) {
            setError((err as Error).message);
            setGuardando(false);
          }
        }}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr]">
          <label className="flex flex-col gap-1.5 text-[13px] font-semibold sm:col-span-2 lg:col-span-1">
            Role
            <input value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="E.g. Data engineer" className={campo} />
          </label>
          <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
            Department <span className="sr-only">(optional)</span>
            <input value={departamento} onChange={(e) => setDepartamento(e.target.value)} className={campo} />
          </label>
          <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
            Location <span className="sr-only">(optional)</span>
            <input value={ubicacion} onChange={(e) => setUbicacion(e.target.value)} placeholder="City, Remote or Hybrid" className={campo} />
          </label>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="m-notas" className="text-[13px] font-semibold">
            What you are looking for <span className="font-normal text-muted">· optional</span>
          </label>
          <RichText
            id="m-notas"
            onChange={setNotas}
            placeholder="Experience, industry, must haves, what worries you…"
          />
          <span className="text-[13px] text-muted">The more you say about the must haves, the better Claude knows what to check first.</span>
        </div>
        {error && <Aviso>{error}</Aviso>}
        <div className="flex flex-wrap items-center gap-3 border-t border-rule pt-4">
          <button type="submit" disabled={!titulo.trim() || guardando} className={btn1}>
            {guardando && <Spinner />} Create position
          </button>
          <Link href="/positions" className={`${enlace} text-muted`}>
            Cancel
          </Link>
        </div>
      </form>
    </section>
  );
}

"use client";
// Applicants waiting in the ATS or job boards. Without the customer's key a connector answers with a
// simulated response in that platform's own format, and says so.
import { useEffect, useState } from "react";
import { Aviso, btn1, Chip, Spinner } from "@/components/ui";
import type { Bandeja } from "@/lib/ats";
import { api } from "@/lib/client";
import type { Posicion } from "@/lib/positions";

interface InfoConector {
  id: string;
  nombre: string;
  acceso: "clave" | "partner";
  conectado: boolean;
}

function haceDias(iso: string | null) {
  if (!iso) return null;
  const d = Math.round((Date.parse("2026-12-12T12:00:00Z") - Date.parse(iso)) / 86_400_000);
  return d <= 0 ? "hoy" : d === 1 ? "ayer" : `hace ${d} días`;
}

export function FromAts({
  posicion,
  onTraer,
  forma = "fichas",
  inicial = null,
}: {
  posicion: Posicion;
  onTraer: (plataforma: string, nombre: string, inscritos: { externalId: string; nombre: string }[]) => Promise<void>;
  /** "lateral": platforms listed on the left; "fichas": platforms as chips above the list. */
  forma?: "lateral" | "fichas";
  inicial?: string | null;
}) {
  const [conectores, setConectores] = useState<InfoConector[]>([]);
  const [sel, setSel] = useState<string | null>(inicial);
  const [b, setB] = useState<Bandeja | null>(null);
  const [cargando, setCargando] = useState(inicial !== null);
  const [trayendo, setTrayendo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [elegidos, setElegidos] = useState<Set<string>>(new Set());

  function abrir(id: string) {
    setSel(id);
    setB(null);
    setError(null);
    setCargando(true);
    pedir(id);
  }

  // Sets state only after the request, so it can also run from the first effect.
  async function pedir(id: string) {
    try {
      const d = await api<Bandeja>(`/api/positions/${posicion.id}/ats?plataforma=${id}`);
      setB(d);
      setElegidos(new Set(d.inscritos.map((i) => i.externalId)));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    api<{ conectores: InfoConector[] }>(`/api/positions/${posicion.id}/ats`).then((d) => setConectores(d.conectores));
    if (inicial) pedir(inicial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [posicion.id]);

  async function traer() {
    if (!b) return;
    const lista = b.inscritos.filter((i) => elegidos.has(i.externalId));
    setTrayendo(true);
    setB({ ...b, inscritos: b.inscritos.filter((i) => !elegidos.has(i.externalId)) });
    setElegidos(new Set());
    await onTraer(b.plataforma.id, b.plataforma.nombre, lista);
    setTrayendo(false);
  }

  const alternar = (id: string) =>
    setElegidos((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const ats = conectores.filter((c) => c.acceso === "clave");
  const portales = conectores.filter((c) => c.acceso === "partner");

  const selector =
    forma === "lateral" ? (
      <nav aria-label="Plataformas" className="flex flex-col gap-3">
        {[
          { titulo: "ATS", lista: ats },
          { titulo: "Portales de empleo", lista: portales },
        ].map((g) => (
          <div key={g.titulo} className="flex flex-col gap-0.5">
            <span className="px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-zinc-500">{g.titulo}</span>
            {g.lista.map((c) => (
              <button
                key={c.id}
                onClick={() => abrir(c.id)}
                aria-current={sel === c.id ? "true" : undefined}
                className={`flex min-h-11 items-center justify-between rounded-lg px-3 text-left text-sm ${
                  sel === c.id ? "bg-white font-semibold shadow-sm ring-1 ring-stone-200" : "font-medium text-zinc-700 hover:bg-white/70"
                }`}
              >
                {c.nombre}
                {c.conectado && <span aria-label="conectado" className="h-1.5 w-1.5 rounded-full bg-emerald-600" />}
              </button>
            ))}
          </div>
        ))}
      </nav>
    ) : (
      <div role="radiogroup" aria-label="Plataforma" className="flex flex-wrap gap-1.5">
        {conectores.map((c) => (
          <button
            key={c.id}
            role="radio"
            aria-checked={sel === c.id}
            onClick={() => abrir(c.id)}
            className={`inline-flex min-h-11 items-center gap-1.5 rounded-[10px] border px-3 text-sm font-medium ${
              sel === c.id ? "border-blue-700 bg-blue-50 ring-1 ring-blue-700" : "border-stone-200 bg-white hover:border-zinc-400"
            }`}
          >
            {c.conectado && <span aria-label="conectado" className="h-1.5 w-1.5 rounded-full bg-emerald-600" />}
            {c.nombre}
          </button>
        ))}
      </div>
    );

  const contenido = (
    <div className="flex min-w-0 flex-1 flex-col gap-2.5">
      {!sel && forma === "lateral" && (
        <p className="py-10 text-center text-sm text-zinc-500">Elige dónde recibes candidaturas para ver quién se ha inscrito en {posicion.titulo}.</p>
      )}
      {cargando && (
        <p className="inline-flex items-center gap-2 py-2 text-sm text-zinc-600">
          <Spinner /> Pidiendo los inscritos…
        </p>
      )}
      {error && <Aviso>{error}</Aviso>}
      {b && (
        <>
          {b.modo === "simulado" ? (
            <p className="rounded-[10px] bg-amber-50 px-3 py-2.5 text-[13px] text-amber-900">
              <strong>Simulado.</strong> Sin {b.plataforma.acceso === "partner" ? "acuerdo de partner" : "clave"} de {b.plataforma.nombre} respondemos
              con el formato de su API y personas de la red. {b.plataforma.comoConectar}
            </p>
          ) : (
            <p className="text-[13px] text-emerald-800">Conectado a {b.plataforma.nombre} con tu clave.</p>
          )}
          {b.inscritos.length === 0 ? (
            <p className="py-3 text-sm text-zinc-500">No hay inscritos nuevos en {b.plataforma.nombre}.</p>
          ) : (
            <>
              <ul>
                {b.inscritos.map((i) => (
                  <li key={i.externalId}>
                    <label className="flex min-h-11 cursor-pointer items-center gap-3 border-t border-stone-100 py-2">
                      <input
                        type="checkbox"
                        checked={elegidos.has(i.externalId)}
                        onChange={() => alternar(i.externalId)}
                        className="h-[18px] w-[18px] shrink-0 accent-zinc-900"
                      />
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="text-sm font-semibold">{i.nombre}</span>
                        <span className="truncate text-[13px] text-zinc-500">
                          {[i.titular, i.fase, haceDias(i.aplicado)].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                      {!i.cv && <Chip tono="ninguno">Sin CV por API</Chip>}
                    </label>
                  </li>
                ))}
              </ul>
              <button onClick={traer} disabled={!elegidos.size || trayendo} className={`${btn1} self-start`}>
                {trayendo && <Spinner />} Traer {elegidos.size} y comprobar
              </button>
            </>
          )}
          <details className="text-[13px]">
            <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-blue-800">Ver la llamada a la API</summary>
            <p className="mb-1.5 break-all font-mono text-xs text-zinc-700">
              {b.peticion.metodo} {b.peticion.url}
              <br />
              <span className="text-zinc-500">Auth: {b.peticion.auth}</span>
            </p>
            <pre className="max-h-72 overflow-auto rounded-lg bg-stone-50 p-3 font-mono text-[11px] leading-relaxed text-zinc-700">
              {JSON.stringify(b.bruto, null, 2)}
            </pre>
          </details>
        </>
      )}
    </div>
  );

  return forma === "lateral" ? (
    <div className="flex flex-col gap-4 md:flex-row">
      <div className="shrink-0 rounded-xl bg-stone-100 p-2 md:w-52">{selector}</div>
      {contenido}
    </div>
  ) : (
    <div className="flex flex-col gap-3">
      {selector}
      {contenido}
    </div>
  );
}

"use client";
// Add candidates with as little friction as possible: drop CVs (they are checked on arrival), paste one,
// pull applicants from an ATS, or take an example CV from the network.
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { DesdeAts } from "@/components/DesdeAts";
import { Aviso, btn1, btn2, Cargando, ChipVeredicto, campo, enlace, etiquetaSeccion, Miga, Spinner, tarjeta } from "@/components/ui";
import { api, usePosicion } from "@/lib/cliente";
import type { CandidatoPos } from "@/lib/posiciones";
import { prioridad } from "@/lib/prioridad";

interface Envio {
  clave: string;
  nombre: string;
  estado: "enviando" | "listo" | "error";
  candidato?: CandidatoPos;
  error?: string;
}

const EN_PARALELO = 3;

export function AnadirCandidatos() {
  const { id } = useParams<{ id: string }>();
  const { posicion, error } = usePosicion(id);
  const [envios, setEnvios] = useState<Envio[]>([]);
  const [encima, setEncima] = useState(false);
  const [pegar, setPegar] = useState(false);
  const [texto, setTexto] = useState("");
  const input = useRef<HTMLInputElement>(null);

  const poner = (clave: string, cambio: Partial<Envio>) =>
    setEnvios((es) => es.map((e) => (e.clave === clave ? { ...e, ...cambio } : e)));

  async function enviar(clave: string, body: FormData) {
    try {
      const d = await api<{ candidato: CandidatoPos }>(`/api/posiciones/${id}/candidatos`, { method: "POST", body });
      const c = d.candidato;
      poner(clave, c.estado === "error" ? { estado: "error", error: c.error ?? undefined, candidato: c } : { estado: "listo", candidato: c, nombre: c.nombre });
    } catch (e) {
      poner(clave, { estado: "error", error: (e as Error).message });
    }
  }

  async function subir(ficheros: File[]) {
    const validos = ficheros.filter((f) => /\.(pdf|txt|md)$/i.test(f.name) || f.type === "application/pdf" || f.type.startsWith("text/"));
    const nuevos = validos.map((f) => ({ f, clave: `${f.name}-${f.size}-${Math.random()}` }));
    setEnvios((es) => [...nuevos.map(({ f, clave }) => ({ clave, nombre: f.name, estado: "enviando" as const })), ...es]);
    if (validos.length < ficheros.length)
      setEnvios((es) => [
        ...ficheros
          .filter((f) => !validos.includes(f))
          .map((f) => ({ clave: `${f.name}-x-${Math.random()}`, nombre: f.name, estado: "error" as const, error: "Solo PDF o texto. Si es Word, guárdalo como PDF." })),
        ...es,
      ]);
    // A few at a time: each CV is one Claude call.
    const cola = [...nuevos];
    await Promise.all(
      Array.from({ length: EN_PARALELO }, async () => {
        for (let x = cola.shift(); x; x = cola.shift()) {
          const body = new FormData();
          body.append("fichero", x.f);
          await enviar(x.clave, body);
        }
      }),
    );
  }

  function enviarTexto() {
    const clave = `texto-${Date.now()}`;
    setEnvios((es) => [{ clave, nombre: "CV pegado", estado: "enviando" }, ...es]);
    const body = new FormData();
    body.append("texto", texto);
    setTexto("");
    setPegar(false);
    enviar(clave, body);
  }

  if (error) return <main className="mx-auto w-full max-w-6xl px-6 pt-8"><Aviso>{error}</Aviso></main>;
  if (!posicion) return <Cargando />;

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-6 pb-14 pt-5">
      <div className="flex flex-col gap-2.5">
        <Miga pasos={[{ href: "/", texto: "Posiciones" }, { href: `/posiciones/${id}`, texto: posicion.titulo }, { texto: "Añadir candidatos" }]} />
        <h1 className="text-3xl font-bold tracking-tight">Añadir candidatos</h1>
        <p className="text-[15px] text-zinc-500">Cada CV se comprueba solo en cuanto llega, en unos segundos. No tienes que pulsar nada más.</p>
      </div>

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[3fr_2fr]">
        <section aria-label="Subir CV" className={`${tarjeta} overflow-hidden`}>
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setEncima(true);
            }}
            onDragLeave={() => setEncima(false)}
            onDrop={(e) => {
              e.preventDefault();
              setEncima(false);
              subir([...e.dataTransfer.files]);
            }}
            className={`m-4 flex flex-col items-center gap-2.5 rounded-[10px] border-2 border-dashed px-5 py-8 text-center ${
              encima ? "border-blue-700 bg-blue-50" : "border-stone-300 bg-stone-50"
            }`}
          >
            <svg aria-hidden width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#52525B" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 15V4M8 8l4-4 4 4M4 15v4h16v-4" />
            </svg>
            <span className="hidden text-[17px] font-semibold sm:block">Arrastra aquí los CV en PDF</span>
            <span className="max-w-sm text-[13px] text-zinc-500">
              Uno o muchos a la vez. También sirven los CV que descargas de InfoJobs o LinkedIn.
            </span>
            <input
              ref={input}
              type="file"
              multiple
              accept=".pdf,.txt,.md,application/pdf,text/plain"
              className="hidden"
              onChange={(e) => {
                subir([...(e.target.files ?? [])]);
                e.target.value = "";
              }}
            />
            <div className="mt-1 flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
              <button onClick={() => input.current?.click()} className={btn1}>
                Elegir archivos
              </button>
              <button onClick={() => setPegar((x) => !x)} className={enlace}>
                o pega el texto de un CV
              </button>
            </div>
          </div>

          {pegar && (
            <div className="flex flex-col gap-2 px-5 pb-4">
              <label htmlFor="cv-texto" className="text-sm font-semibold">
                Texto del CV
              </label>
              <textarea id="cv-texto" value={texto} onChange={(e) => setTexto(e.target.value)} rows={7} className={`${campo} font-mono text-xs`} />
              <button onClick={enviarTexto} disabled={!texto.trim()} className={`${btn1} self-start`}>
                Añadir y comprobar
              </button>
            </div>
          )}

          {envios.length > 0 && (
            <div className="flex flex-col px-5 pb-2">
              <h2 className={`${etiquetaSeccion} mb-1`}>Recibidos ahora</h2>
              {envios.map((e) => (
                <FilaEnvio key={e.clave} e={e} posId={id} requisitos={posicion.requisitos} />
              ))}
            </div>
          )}

          <p className="border-t border-stone-100 bg-stone-50 px-5 py-3.5 text-[13px] text-zinc-500">
            Al subir un CV confirmas que el candidato sabe que lo contrastamos con la red. Antes de escribir a sus
            referencias, le pedimos permiso desde la posición.
          </p>
        </section>

        <div className="flex flex-col gap-5">
          <DesdeAts posicion={posicion} />
          <EjemploRed onEnviado={(clave, nombre) => setEnvios((es) => [{ clave, nombre, estado: "enviando" }, ...es])} onResultado={enviar} />
          <section className={`${tarjeta} flex flex-col gap-2 bg-stone-50 p-5`}>
            <h2 className="text-base font-bold">¿Vienen de LinkedIn o InfoJobs?</h2>
            <p className="text-sm text-zinc-700">
              Sin un acuerdo de partner no dejan sacar los inscritos automáticamente. Descarga el CV del candidato y
              arrástralo aquí.
            </p>
          </section>
        </div>
      </div>

      <Link href={`/posiciones/${id}`} className={`${btn2} self-start`}>
        Volver a {posicion.titulo}
      </Link>
    </main>
  );
}

function FilaEnvio({ e, posId, requisitos }: { e: Envio; posId: string; requisitos: Parameters<typeof prioridad>[1] }) {
  const c = e.candidato;
  const pr = c && c.estado === "listo" ? prioridad(c, requisitos) : null;
  return (
    <div className="flex items-start gap-3 border-t border-stone-100 py-3.5">
      <span
        aria-hidden
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-sm font-bold ${
          e.estado === "error" ? "bg-red-50 text-red-700" : e.estado === "listo" ? "bg-emerald-50 text-emerald-700" : "bg-stone-100 text-zinc-500"
        }`}
      >
        {e.estado === "error" ? "!" : e.estado === "listo" ? "✓" : <Spinner />}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-semibold">
            {e.nombre}
            {c?.fichero && c.fichero !== e.nombre && <span className="font-normal text-zinc-500"> · {c.fichero}</span>}
          </span>
          {e.estado === "listo" && c?.resultado && <ChipVeredicto veredicto={c.resultado.veredicto} />}
          {e.estado === "enviando" && <span className="text-[13px] text-zinc-500">Comprobando…</span>}
        </span>
        {e.estado === "enviando" && (
          <span className="text-[13px] text-zinc-500">Leyendo su trayectoria y buscando quién coincidió con él o ella</span>
        )}
        {e.estado === "error" && <span className="text-sm text-red-800">{e.error}</span>}
        {e.estado === "error" && c && (
          <Link href={`/posiciones/${posId}`} className={enlace}>
            Pegar el texto desde la posición
          </Link>
        )}
        {pr && (
          <>
            <span className="text-[13px] text-zinc-600">{pr.titular}</span>
            <Link href={`/posiciones/${posId}/candidatos/${c!.id}`} className={`${enlace} self-start`}>
              Ver su ficha
            </Link>
          </>
        )}
      </div>
    </div>
  );
}

function EjemploRed({
  onEnviado,
  onResultado,
}: {
  onEnviado: (clave: string, nombre: string) => void;
  onResultado: (clave: string, body: FormData) => void;
}) {
  const [personas, setPersonas] = useState<{ id: string; nombre: string; rol: string }[]>([]);
  const [sel, setSel] = useState("R021");
  const [mentiras, setMentiras] = useState(true);
  useEffect(() => {
    api<{ personas: { id: string; nombre: string; rol: string }[] }>("/api/demo").then((d) => setPersonas(d.personas));
  }, []);
  return (
    <section className={`${tarjeta} flex flex-col gap-3 p-5`}>
      <h2 className="text-base font-bold">CV de ejemplo de la red</h2>
      <p className="text-sm text-zinc-700">Para la demo: el CV de alguien de la red, con o sin mentiras inyectadas.</p>
      <label htmlFor="ejemplo" className="sr-only">
        Persona
      </label>
      <select id="ejemplo" value={sel} onChange={(e) => setSel(e.target.value)} className={campo}>
        {personas.map((p) => (
          <option key={p.id} value={p.id}>
            {p.nombre} · {p.rol}
          </option>
        ))}
      </select>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" checked={mentiras} onChange={(e) => setMentiras(e.target.checked)} className="h-4 w-4 accent-zinc-900" />
          Con mentiras
        </label>
        <button
          onClick={() => {
            const clave = `demo-${Date.now()}`;
            onEnviado(clave, personas.find((p) => p.id === sel)?.nombre ?? sel);
            const body = new FormData();
            body.append("personaId", sel);
            if (mentiras) body.append("mentiras", "1");
            onResultado(clave, body);
          }}
          disabled={!personas.length}
          className={btn2}
        >
          Añadir
        </button>
      </div>
    </section>
  );
}

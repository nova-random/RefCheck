"use client";

import { useEffect, useMemo, useState } from "react";
import { Resultado, type Respuesta } from "@/components/CheckResult";
import { Aviso, btn1, btn2, campo, Spinner, tarjeta, tTitulo } from "@/components/ui";
import type { Informe } from "@/lib/claude";
import type { CvClaims, MentiraInyectada } from "@/lib/types";

interface PersonaDemo {
  id: string;
  nombre: string;
  rol: string;
}


export default function ComprobarCv() {
  const [personas, setPersonas] = useState<PersonaDemo[]>([]);
  const [hayClave, setHayClave] = useState(true);
  const [demoId, setDemoId] = useState("R001");
  const [conMentiras, setConMentiras] = useState(true);
  const [texto, setTexto] = useState("");
  const [fichero, setFichero] = useState<File | null>(null);
  const [demo, setDemo] = useState<{ texto: string; claims: CvClaims; mentiras: MentiraInyectada[] } | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [respuesta, setRespuesta] = useState<Respuesta | null>(null);
  const [informe, setInforme] = useState<Informe | null>(null);
  const [informeEstado, setInformeEstado] = useState<"idle" | "cargando" | "error">("idle");
  const [segundos, setSegundos] = useState<number | null>(null);

  useEffect(() => {
    fetch("/api/demo")
      .then((r) => r.json())
      .then((d) => {
        setPersonas(d.personas);
        setHayClave(d.hayClave);
      });
  }, []);

  async function cargarDemo() {
    const r = await fetch(`/api/demo?id=${demoId}&mentiras=${conMentiras ? 1 : 0}`);
    const d = await r.json();
    setDemo(d);
    setTexto(d.texto);
    setFichero(null);
    setRespuesta(null);
    setInforme(null);
  }

  async function comprobar() {
    setCargando(true);
    setError(null);
    setRespuesta(null);
    setInforme(null);
    setInformeEstado("idle");
    const t0 = performance.now();
    const form = new FormData();
    if (fichero) form.append("cv", fichero);
    if (texto.trim()) form.append("texto", texto);
    // Without an API key the demo CV is checked from its structured version, as long as it was not edited.
    if (demo && texto === demo.texto) form.append("claims", JSON.stringify(demo.claims));
    try {
      const r = await fetch("/api/check", { method: "POST", body: form });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      setRespuesta(d);
      setSegundos((performance.now() - t0) / 1000);
      if (hayClave) {
        setInformeEstado("cargando");
        fetch("/api/report", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ claims: d.claims, resultado: d.resultado }),
        })
          .then(async (ri) => {
            const di = await ri.json();
            if (!ri.ok) throw new Error(di.error);
            setInforme(di);
            setInformeEstado("idle");
          })
          .catch(() => setInformeEstado("error"));
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setCargando(false);
    }
  }

  const mentirasVistas = useMemo(() => {
    if (!respuesta || !demo || texto !== demo.texto) return null;
    return demo.mentiras.map((m) => ({
      ...m,
      pillada: respuesta.resultado.hallazgos.some(
        (h) =>
          (h.nivel === "alerta" || h.nivel === "aviso") &&
          m.detectadaPor.includes(h.codigo) &&
          (m.etapa === null || h.etapa === m.etapa || respuesta.extraccion === "claude"),
      ),
    }));
  }, [respuesta, demo, texto]);

  return (
    <div className="min-h-full">
      <div className="mx-auto max-w-6xl px-4 pt-7 sm:px-7">
        <h1 className={tTitulo}>Comprobar un CV</h1>
        <p className="mt-1.5 text-[15px] text-muted">Contrasta un CV suelto con la red en segundos, y di a quién preguntar.</p>
      </div>

      <main className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-7 sm:px-7 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <section className="flex flex-col gap-4">
          <div className={`${tarjeta} p-4`}>
            <label htmlFor="demo" className="mb-2 block text-[13px] font-semibold">
              CV de ejemplo, a partir de la red
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <select
                id="demo"
                value={demoId}
                onChange={(e) => setDemoId(e.target.value)}
                className={`${campo} min-w-0 flex-1 basis-56 text-sm`}
              >
                {personas.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.id} · {p.nombre} · {p.rol}
                  </option>
                ))}
              </select>
              <label className="flex min-h-11 items-center gap-2 text-sm">
                <input type="checkbox" className="h-4 w-4 accent-accent" checked={conMentiras} onChange={(e) => setConMentiras(e.target.checked)} />
                Con mentiras
              </label>
              <button
                onClick={cargarDemo}
                className={btn2}
              >
                Cargar
              </button>
            </div>
          </div>

          <div className={`${tarjeta} flex flex-col gap-3 p-4`}>
            <label className="text-[13px] font-semibold" htmlFor="cv">
              CV del candidato
            </label>
            <textarea
              id="cv"
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              placeholder="Pega aquí el texto del CV, o sube un PDF."
              className={`${campo} h-80 resize-y p-3 text-sm leading-relaxed`}
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <input
                type="file"
                accept=".pdf,.txt,application/pdf,text/plain"
                onChange={(e) => setFichero(e.target.files?.[0] ?? null)}
                aria-label="Subir el CV en PDF o texto"
                className="min-w-0 text-sm text-muted file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-control file:border file:border-control-border file:bg-surface file:px-4 file:text-sm file:font-semibold file:text-ink hover:file:bg-none-tint"
              />
              <button
                onClick={comprobar}
                disabled={cargando || (!texto.trim() && !fichero)}
                className={btn1}
              >
                {cargando ? "Comprobando…" : "Comprobar"}
              </button>
            </div>
            {!hayClave && (
              <p className="text-[13px] text-review">
                Sin ANTHROPIC_API_KEY: solo funcionan los CV de ejemplo sin editar, y no hay informe de Claude.
              </p>
            )}
            {error && <Aviso>{error}</Aviso>}
          </div>
        </section>

        <section aria-live="polite" className="flex min-w-0 flex-col">
          {!respuesta && !cargando && (
            <div className="rounded-panel border border-dashed border-control-border p-8 text-sm text-muted">
              Carga un CV de ejemplo o pega uno y pulsa Comprobar. Verás qué etapas se confirman con los datos de la
              red, cuáles se contradicen y quién trabajó allí a la vez.
            </div>
          )}
          {cargando && (
            <div role="status" className="flex items-center gap-3 p-8 text-sm text-muted">
              <Spinner />
              Leyendo el CV y cruzándolo con empresas, historiales y relaciones…
            </div>
          )}
          {respuesta && (
            <Resultado
              r={respuesta}
              segundos={segundos}
              mentiras={mentirasVistas}
              informe={informe}
              informeEstado={hayClave ? informeEstado : "sin_clave"}
            />
          )}
        </section>
      </main>
    </div>
  );
}


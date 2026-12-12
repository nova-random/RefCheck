"use client";

import { useEffect, useMemo, useState } from "react";
import { Resultado, type Respuesta } from "@/components/CheckResult";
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
    <div className="min-h-full text-zinc-900">
      <div className="mx-auto max-w-6xl px-6 pt-8">
        <h1 className="text-3xl font-bold tracking-tight">Comprobar un CV</h1>
        <p className="mt-1.5 text-[15px] text-zinc-500">Contrasta un CV suelto con la red en segundos, y di a quién preguntar.</p>
      </div>

      <main className="mx-auto grid max-w-6xl gap-6 px-6 py-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <section className="flex flex-col gap-4">
          <div className="rounded-lg border border-zinc-200 bg-white p-4">
            <p className="mb-2 text-sm font-medium">CV de ejemplo, a partir de la red</p>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={demoId}
                onChange={(e) => setDemoId(e.target.value)}
                className="min-w-0 flex-1 rounded-md border border-zinc-300 bg-white px-2 py-1.5 text-sm"
              >
                {personas.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.id} · {p.nombre} · {p.rol}
                  </option>
                ))}
              </select>
              <label className="flex items-center gap-1.5 text-sm text-zinc-700">
                <input type="checkbox" checked={conMentiras} onChange={(e) => setConMentiras(e.target.checked)} />
                Con mentiras
              </label>
              <button
                onClick={cargarDemo}
                className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm hover:bg-zinc-50"
              >
                Cargar
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-3 rounded-lg border border-zinc-200 bg-white p-4">
            <label className="text-sm font-medium" htmlFor="cv">
              CV del candidato
            </label>
            <textarea
              id="cv"
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              placeholder="Pega aquí el texto del CV, o sube un PDF."
              className="h-80 resize-y rounded-md border border-zinc-300 p-3 font-mono text-xs leading-relaxed"
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <input
                type="file"
                accept=".pdf,.txt,application/pdf,text/plain"
                onChange={(e) => setFichero(e.target.files?.[0] ?? null)}
                className="text-sm text-zinc-600 file:mr-2 file:rounded-md file:border file:border-zinc-300 file:bg-white file:px-2 file:py-1 file:text-sm"
              />
              <button
                onClick={comprobar}
                disabled={cargando || (!texto.trim() && !fichero)}
                className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-40"
              >
                {cargando ? "Comprobando…" : "Comprobar"}
              </button>
            </div>
            {!hayClave && (
              <p className="text-xs text-amber-700">
                Sin ANTHROPIC_API_KEY: solo funcionan los CV de ejemplo sin editar, y no hay informe de Claude.
              </p>
            )}
            {error && <p className="text-sm text-red-700">{error}</p>}
          </div>
        </section>

        <section className="flex flex-col gap-4">
          {!respuesta && !cargando && (
            <div className="rounded-lg border border-dashed border-zinc-300 p-8 text-sm text-zinc-500">
              Carga un CV de ejemplo o pega uno y pulsa Comprobar. Verás qué etapas se confirman con los datos de la
              red, cuáles se contradicen y quién trabajó allí a la vez.
            </div>
          )}
          {cargando && (
            <div className="rounded-lg border border-zinc-200 bg-white p-8 text-sm text-zinc-500">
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


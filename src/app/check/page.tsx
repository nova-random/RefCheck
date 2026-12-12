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
    <div className="min-h-full text-ink">
      <div className="mx-auto max-w-6xl px-6 pt-8">
        <h1 className="text-[40px] max-sm:text-[30px] font-semibold tracking-[-0.022em] leading-[1.08]">Check a CV</h1>
        <p className="mt-1.5 text-[15px] text-muted">Check a single CV against the network in seconds, and see who to ask.</p>
      </div>

      <main className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <section className="flex flex-col gap-4">
          <div className="rounded-panel border border-rule bg-surface p-4">
            <p className="mb-2 text-sm font-medium">Example CV, built from the network</p>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={demoId}
                onChange={(e) => setDemoId(e.target.value)}
                className="min-w-0 flex-1 rounded-control border border-control-border bg-surface px-2 py-1.5 text-sm"
              >
                {personas.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.id} · {p.nombre} · {p.rol}
                  </option>
                ))}
              </select>
              <label className="flex items-center gap-1.5 text-sm text-ink">
                <input type="checkbox" checked={conMentiras} onChange={(e) => setConMentiras(e.target.checked)} />
                With lies
              </label>
              <button
                onClick={cargarDemo}
                className="rounded-control border border-control-border px-3 py-1.5 text-sm hover:bg-none-tint"
              >
                Load
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-3 rounded-panel border border-rule bg-surface p-4">
            <label className="text-sm font-medium" htmlFor="cv">
              Candidate’s CV
            </label>
            <textarea
              id="cv"
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              placeholder="Paste the CV text here, or upload a PDF."
              className="h-80 resize-y rounded-control border border-control-border p-3 text-[13.5px] leading-relaxed"
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <input
                type="file"
                accept=".pdf,.txt,application/pdf,text/plain"
                onChange={(e) => setFichero(e.target.files?.[0] ?? null)}
                className="text-sm text-muted file:mr-2 file:rounded-control file:border file:border-control-border file:bg-surface file:px-2 file:py-1 file:text-sm"
              />
              <button
                onClick={comprobar}
                disabled={cargando || (!texto.trim() && !fichero)}
                className="rounded-control bg-ink px-4 py-2 text-sm font-medium text-paper hover:bg-accent-hover disabled:opacity-40"
              >
                {cargando ? "Checking…" : "Check"}
              </button>
            </div>
            {!hayClave && (
              <p className="text-xs text-review">
                No ANTHROPIC_API_KEY: only unedited example CVs work, and there is no report from Claude.
              </p>
            )}
            {error && <p className="text-sm text-risk">{error}</p>}
          </div>
        </section>

        <section className="flex flex-col gap-4">
          {!respuesta && !cargando && (
            <div className="rounded-panel border border-dashed border-control-border p-8 text-sm text-muted">
              Load an example CV or paste one and press Check. You will see which stages the network data confirms,
              which it contradicts, and who worked there at the same time.
            </div>
          )}
          {cargando && (
            <div className="rounded-panel border border-rule bg-surface p-8 text-sm text-muted">
              Reading the CV and cross-checking it with companies, work histories and connections…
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


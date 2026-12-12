"use client";

import { useEffect, useMemo, useState } from "react";
import type { Informe } from "@/lib/claude";
import type { CvClaims, Hallazgo, MentiraInyectada, Referente, ResultadoCheck } from "@/lib/types";

interface PersonaDemo {
  id: string;
  nombre: string;
  rol: string;
}

interface Respuesta {
  claims: CvClaims;
  resultado: ResultadoCheck;
  extraccion: "claude" | "demo";
}

const ESTADO = {
  confirmada: { label: "Confirmada", cls: "bg-emerald-50 text-emerald-800 ring-emerald-200" },
  corroborable: { label: "Hay quien lo confirme", cls: "bg-sky-50 text-sky-800 ring-sky-200" },
  no_verificable: { label: "No verificable", cls: "bg-zinc-100 text-zinc-700 ring-zinc-200" },
  contradicha: { label: "Contradicha", cls: "bg-red-50 text-red-800 ring-red-200" },
} as const;

const NIVEL = {
  alerta: { dot: "bg-red-500", text: "text-red-800" },
  aviso: { dot: "bg-amber-500", text: "text-amber-800" },
  info: { dot: "bg-zinc-400", text: "text-zinc-700" },
  ok: { dot: "bg-emerald-500", text: "text-emerald-800" },
} as const;

const VEREDICTO = {
  Consistente: "text-emerald-700",
  Revisar: "text-amber-700",
  "Alto riesgo": "text-red-700",
} as const;

const VIA = {
  directa: "Conexión directa",
  dos_saltos: "A dos saltos",
  sin_camino: "Sin camino en la red",
} as const;

export default function Home() {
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
        fetch("/api/informe", {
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
    <div className="min-h-full bg-zinc-50 text-zinc-900">
      <header className="border-b border-zinc-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-baseline gap-3 px-6 py-4">
          <h1 className="text-lg font-semibold tracking-tight">Fast check</h1>
          <p className="text-sm text-zinc-500">Contrasta un CV con la red en segundos, y di a quién preguntar.</p>
        </div>
      </header>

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

function Resultado({
  r,
  segundos,
  mentiras,
  informe,
  informeEstado,
}: {
  r: Respuesta;
  segundos: number | null;
  mentiras: (MentiraInyectada & { pillada: boolean })[] | null;
  informe: Informe | null;
  informeEstado: "idle" | "cargando" | "error" | "sin_clave";
}) {
  const { claims, resultado } = r;
  const porEtapa = (i: number) => resultado.hallazgos.filter((h) => h.etapa === i && h.nivel !== "ok");
  const generales = resultado.hallazgos.filter((h) => h.etapa === null);
  const alertas = resultado.hallazgos.filter((h) => h.nivel === "alerta").length;
  const avisos = resultado.hallazgos.filter((h) => h.nivel === "aviso").length;

  return (
    <>
      <div className="rounded-lg border border-zinc-200 bg-white p-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm text-zinc-500">{claims.nombre}</p>
            <p className={`text-2xl font-semibold ${VEREDICTO[resultado.veredicto]}`}>{resultado.veredicto}</p>
            <p className="mt-1 text-sm text-zinc-600">
              {alertas} {alertas === 1 ? "alerta" : "alertas"} · {avisos} {avisos === 1 ? "aviso" : "avisos"} ·{" "}
              {resultado.referentes.length} {resultado.referentes.length === 1 ? "persona puede" : "personas pueden"}{" "}
              confirmar etapas
            </p>
          </div>
          <div className="text-right">
            <p className="text-4xl font-semibold tabular-nums">{resultado.puntuacion}</p>
            <p className="text-xs text-zinc-500">de 100{segundos !== null && ` · ${segundos.toFixed(1)} s`}</p>
          </div>
        </div>
        <p className="mt-3 border-t border-zinc-100 pt-3 text-xs text-zinc-500">
          {resultado.candidato
            ? `En la red como ${resultado.candidato.persona_id} (${resultado.candidato.nombre}): ${resultado.candidato.metodo.toLowerCase()}. Se compara con su historial registrado.`
            : "No está en la red: solo se comprueban empresas, fechas y quién trabajó allí."}{" "}
          {r.extraccion === "claude" ? "CV leído por Claude." : "CV de ejemplo leído sin IA."}
        </p>
      </div>

      {mentiras && mentiras.length > 0 && (
        <div className="rounded-lg border border-zinc-200 bg-white p-4">
          <p className="mb-2 text-sm font-medium">
            Mentiras inyectadas: {mentiras.filter((m) => m.pillada).length} de {mentiras.length} detectadas
          </p>
          <ul className="space-y-1 text-sm">
            {mentiras.map((m) => (
              <li key={m.tipo} className="flex gap-2">
                <span className={m.pillada ? "text-emerald-700" : "text-red-700"}>{m.pillada ? "✓" : "✗"}</span>
                <span className="text-zinc-700">{m.descripcion}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="rounded-lg border border-zinc-200 bg-white">
        <p className="border-b border-zinc-100 px-4 py-3 text-sm font-medium">Trayectoria que declara</p>
        <ol className="divide-y divide-zinc-100">
          {claims.experiencias.map((x, i) => {
            const e = resultado.etapas[i];
            const est = ESTADO[e?.estado ?? "no_verificable"];
            return (
              <li key={i} className="px-4 py-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{x.puesto}</p>
                    <p className="text-sm text-zinc-600">
                      {x.empresa} · {x.inicio || "?"} – {x.fin || "actualidad"}
                    </p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs ring-1 ${est.cls}`}>{est.label}</span>
                </div>
                {porEtapa(i).length > 0 && (
                  <ul className="mt-2 space-y-1">
                    {porEtapa(i).map((h, k) => (
                      <LineaHallazgo key={k} h={h} />
                    ))}
                  </ul>
                )}
                {e && e.referentes > 0 && (
                  <p className="mt-1 text-xs text-sky-700">
                    {e.referentes} {e.referentes === 1 ? "persona de la red estaba" : "personas de la red estaban"} allí
                    a la vez
                  </p>
                )}
              </li>
            );
          })}
        </ol>
        {generales.length > 0 && (
          <ul className="space-y-1 border-t border-zinc-100 px-4 py-3">
            {generales.map((h, k) => (
              <LineaHallazgo key={k} h={h} />
            ))}
          </ul>
        )}
      </div>

      {resultado.referentes.length > 0 && <Referentes refs={resultado.referentes} claims={claims} />}

      <div className="rounded-lg border border-zinc-200 bg-white p-4">
        <p className="mb-2 text-sm font-medium">Informe de Claude</p>
        {informeEstado === "sin_clave" && (
          <p className="text-sm text-zinc-500">Añade ANTHROPIC_API_KEY para el resumen y las preguntas de entrevista.</p>
        )}
        {informeEstado === "cargando" && <p className="text-sm text-zinc-500">Redactando resumen y preguntas…</p>}
        {informeEstado === "error" && <p className="text-sm text-red-700">No se ha podido redactar el informe.</p>}
        {informe && (
          <div className="space-y-4 text-sm">
            <p className="text-zinc-800">{informe.resumen}</p>
            {informe.riesgos.length > 0 && (
              <div>
                <p className="mb-1 text-xs font-medium uppercase tracking-wide text-zinc-500">Riesgos</p>
                <ul className="space-y-1">
                  {informe.riesgos.map((x, i) => (
                    <li key={i}>
                      <span className="font-medium">{x.titulo}.</span> <span className="text-zinc-700">{x.porque}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div>
              <p className="mb-1 text-xs font-medium uppercase tracking-wide text-zinc-500">Preguntas para la entrevista</p>
              <ol className="list-decimal space-y-1 pl-5 text-zinc-800">
                {informe.preguntas_entrevista.map((q, i) => (
                  <li key={i}>{q}</li>
                ))}
              </ol>
            </div>
            {informe.mensaje_referente && (
              <div>
                <p className="mb-1 text-xs font-medium uppercase tracking-wide text-zinc-500">
                  Mensaje para pedir confirmación
                </p>
                <p className="whitespace-pre-wrap rounded-md bg-zinc-50 p-3 text-zinc-800">{informe.mensaje_referente}</p>
                <button
                  onClick={() => navigator.clipboard.writeText(informe.mensaje_referente!)}
                  className="mt-2 rounded-md border border-zinc-300 px-2 py-1 text-xs hover:bg-zinc-50"
                >
                  Copiar
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
}

function LineaHallazgo({ h }: { h: Hallazgo }) {
  const n = NIVEL[h.nivel];
  return (
    <li className="flex gap-2 text-sm">
      <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.dot}`} />
      <span>
        <span className={`font-medium ${n.text}`}>{h.titulo}.</span> <span className="text-zinc-700">{h.detalle}</span>
        {h.evidencia.length > 0 && <span className="ml-1 font-mono text-xs text-zinc-400">[{h.evidencia.join(", ")}]</span>}
      </span>
    </li>
  );
}

function Referentes({ refs, claims }: { refs: Referente[]; claims: CvClaims }) {
  return (
    <div className="rounded-lg border border-zinc-200 bg-white">
      <p className="border-b border-zinc-100 px-4 py-3 text-sm font-medium">Quién puede confirmarlo</p>
      <ul className="divide-y divide-zinc-100">
        {refs.slice(0, 10).map((x) => (
          <li key={`${x.persona_id}-${x.etapa}`} className="flex flex-wrap items-start justify-between gap-2 px-4 py-2.5">
            <div className="min-w-0">
              <p className="text-sm">
                <span className="font-medium">{x.nombre}</span>{" "}
                <span className="text-zinc-500">
                  · {x.persona_id} · {x.rol_actual}
                </span>
              </p>
              <p className="text-xs text-zinc-600">
                En {x.empresa} a la vez ({x.coincidencia}) · etapa «{claims.experiencias[x.etapa]?.puesto}»
              </p>
              <p className="text-xs text-zinc-500">{x.detalle_via}</p>
            </div>
            <span
              className={`shrink-0 rounded-full px-2 py-0.5 text-xs ring-1 ${
                x.via === "directa"
                  ? "bg-emerald-50 text-emerald-800 ring-emerald-200"
                  : x.via === "dos_saltos"
                    ? "bg-sky-50 text-sky-800 ring-sky-200"
                    : "bg-zinc-100 text-zinc-600 ring-zinc-200"
              }`}
            >
              {VIA[x.via]}
            </span>
          </li>
        ))}
      </ul>
      {refs.length > 10 && <p className="px-4 py-2 text-xs text-zinc-500">Y {refs.length - 10} más.</p>}
    </div>
  );
}

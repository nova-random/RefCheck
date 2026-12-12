"use client";
// The full result of one CV check: verdict, injected lies, stage by stage, references and Claude's report.
import type { Informe } from "@/lib/claude";
import type { CvClaims, Hallazgo, MentiraInyectada, Referente, ResultadoCheck } from "@/lib/types";

export interface Respuesta {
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

export function Resultado({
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
  informeEstado: "idle" | "cargando" | "error" | "sin_clave" | "sin_pedir";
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

      {informeEstado !== "sin_pedir" && (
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
      )}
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

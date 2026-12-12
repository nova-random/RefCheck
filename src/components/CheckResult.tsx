"use client";
// The full result of one CV check: verdict, injected lies, stage by stage with numbered sources,
// who can confirm each stage, and Claude's report. Layout and rules: DESIGN.md §3 and §7.
import { numerarFuentes } from "@/lib/footnotes";
import type { Informe } from "@/lib/claude";
import type { CvClaims, Hallazgo, MentiraInyectada, Referente, ResultadoCheck } from "@/lib/types";
import { btn2, Estado, Etiqueta, Marca, num, TONO_VEREDICTO, tFila, tMeta, tSeccion, tVeredicto, type Tono } from "./ui";

export interface Respuesta {
  claims: CvClaims;
  resultado: ResultadoCheck;
  extraccion: "claude" | "demo";
}

const ESTADO: Record<ResultadoCheck["etapas"][number]["estado"], { tono: Tono; label: string }> = {
  confirmada: { tono: "ok", label: "Confirmada" },
  corroborable: { tono: "pendiente", label: "Hay quien lo confirme" },
  no_verificable: { tono: "ninguno", label: "No verificable" },
  contradicha: { tono: "riesgo", label: "Contradicha" },
};

const NIVEL: Record<Hallazgo["nivel"], string> = {
  alerta: "text-risk",
  aviso: "text-review",
  info: "text-ink",
  ok: "text-ok",
};

const VIA = {
  directa: "Conexión directa",
  dos_saltos: "A dos saltos",
  sin_camino: "Sin camino en la red",
} as const;

// "2021-08" → "08.2021" (DESIGN.md §5). Anything else is shown as written.
const fecha = (s: string) => s.replace(/(\d{4})-(\d{2})/g, "$2.$1").replace(/\s+–\s+/g, "–");
const periodo = (inicio: string | null, fin: string | null) => `${inicio ? fecha(inicio) : "?"}–${fin ? fecha(fin) : "hoy"}`;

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
  const citados = resultado.hallazgos.filter((h) => h.nivel !== "ok");
  const { fuentes, notas } = numerarFuentes(citados);
  const alertas = resultado.hallazgos.filter((h) => h.nivel === "alerta").length;
  const avisos = resultado.hallazgos.filter((h) => h.nivel === "aviso").length;
  const tono = TONO_VEREDICTO[resultado.veredicto];

  return (
    <>
      <section aria-label="Veredicto">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b-2 border-ink pb-[18px]">
          <div className="min-w-0">
            <p className={tMeta}>
              {claims.nombre} · {r.extraccion === "claude" ? "CV leído por Claude" : "CV de ejemplo leído sin IA"}
              {segundos !== null && (
                <>
                  {" "}
                  · comprobado en <span className={num}>{segundos.toFixed(1).replace(".", ",")} s</span>
                </>
              )}
            </p>
            <h2 className={`mt-1.5 flex items-center gap-3.5 ${tVeredicto} ${NIVEL_VEREDICTO[tono]}`}>
              <Marca tono={tono} className="h-[0.3em] w-[0.3em]" />
              {resultado.veredicto}
            </h2>
          </div>
          <p className="text-right">
            <span className={`${num} text-[56px] font-medium leading-[0.9] tracking-[-0.04em] max-[699px]:text-[40px]`}>
              {resultado.puntuacion}
            </span>
            <span className={`${num} text-lg text-muted`}>/100</span>
          </p>
        </div>
        <dl className="grid grid-cols-2 border-b border-rule sm:grid-cols-4">
          <Dato n={alertas} texto={alertas === 1 ? "alerta" : "alertas"} />
          <Dato n={avisos} texto={avisos === 1 ? "aviso" : "avisos"} />
          <Dato n={claims.experiencias.length} texto={claims.experiencias.length === 1 ? "etapa declarada" : "etapas declaradas"} />
          <Dato
            n={resultado.referentes.length}
            texto={resultado.referentes.length === 1 ? "persona puede confirmar" : "personas pueden confirmar"}
          />
        </dl>
        <p className={`mt-3 ${tMeta}`}>
          {resultado.candidato
            ? `En la red como ${resultado.candidato.persona_id} (${resultado.candidato.nombre}): ${resultado.candidato.metodo.toLowerCase()}. Se compara con su historial registrado.`
            : "No está en la red: solo se comprueban empresas, fechas y quién trabajó allí."}
        </p>
      </section>

      {mentiras && mentiras.length > 0 && (
        <section aria-labelledby="mentiras" className="mt-6 rounded-panel border border-rule bg-surface px-5 py-4">
          <h2 id="mentiras" className={tSeccion}>
            Mentiras inyectadas: <span className={num}>{mentiras.filter((m) => m.pillada).length}</span> de{" "}
            <span className={num}>{mentiras.length}</span> detectadas
          </h2>
          <ul className="mt-2 space-y-1.5 text-sm">
            {mentiras.map((m) => (
              <li key={m.tipo} className="flex flex-wrap items-baseline gap-x-3">
                <Estado tono={m.pillada ? "ok" : "riesgo"}>{m.pillada ? "Detectada" : "Sin detectar"}</Estado>
                <span>{m.descripcion}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="trayectoria" className="mt-7">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="trayectoria" className={tSeccion}>
            Trayectoria declarada
          </h2>
          <span className={tMeta}>contrastada con la red Nova</span>
        </div>
        <ol className="mt-1.5">
          {claims.experiencias.map((x, i) => {
            const e = resultado.etapas[i];
            const est = ESTADO[e?.estado ?? "no_verificable"];
            const hs = porEtapa(i);
            return (
              <li key={i} className="grid grid-cols-[1fr_auto] gap-x-[18px] gap-y-0.5 border-b border-rule py-3.5 sm:grid-cols-[120px_1fr_auto]">
                <span className={`${num} col-span-2 text-[13px] text-muted sm:col-span-1 sm:pt-[3px]`}>{periodo(x.inicio, x.fin)}</span>
                <div className="min-w-0">
                  <p className={`${tFila} break-words`}>{x.puesto}</p>
                  <p className={`${tMeta} break-words`}>{x.empresa}</p>
                </div>
                <span className="pt-[3px]">
                  <Estado tono={est.tono}>{est.label}</Estado>
                </span>
                {hs.length > 0 && (
                  <ul className="col-span-2 mt-1.5 space-y-1 sm:col-span-2 sm:col-start-2">
                    {hs.map((h, k) => (
                      <LineaHallazgo key={k} h={h} notas={notas(h)} />
                    ))}
                  </ul>
                )}
                {e && e.referentes > 0 && (
                  <p className={`col-span-2 ${tMeta} sm:col-start-2`}>
                    <span className={num}>{e.referentes}</span>{" "}
                    {e.referentes === 1 ? "persona de la red estaba" : "personas de la red estaban"} allí a la vez
                  </p>
                )}
              </li>
            );
          })}
        </ol>
        {generales.some((h) => h.nivel !== "ok") && (
          <ul className="space-y-1 border-b border-rule py-3.5">
            {generales
              .filter((h) => h.nivel !== "ok")
              .map((h, k) => (
                <LineaHallazgo key={k} h={h} notas={notas(h)} />
              ))}
          </ul>
        )}
        {fuentes.length > 0 && (
          <ol aria-label="Fuentes" className={`${num} mt-4 space-y-0.5 text-xs leading-[1.8] text-muted`}>
            {fuentes.map((f, i) => (
              <li key={f} id={`fuente-${i + 1}`}>
                <span className="font-medium text-accent">[{i + 1}]</span> {f}
              </li>
            ))}
          </ol>
        )}
      </section>

      {resultado.referentes.length > 0 && <Referentes refs={resultado.referentes} claims={claims} />}

      {informeEstado !== "sin_pedir" && (
        <section aria-labelledby="informe" className="mt-8 border-t border-rule pt-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="informe" className={tSeccion}>
              Informe
            </h2>
            <span className={tMeta}>Redactado por Claude a partir del chequeo</span>
          </div>
          {informeEstado === "sin_clave" && (
            <p className={`mt-2 ${tMeta}`}>Añade ANTHROPIC_API_KEY para el resumen y las preguntas de entrevista.</p>
          )}
          {informeEstado === "cargando" && <p className={`mt-2 ${tMeta}`}>Redactando resumen y preguntas…</p>}
          {informeEstado === "error" && <p className="mt-2 text-sm text-risk">No se ha podido redactar el informe.</p>}
          {informe && (
            <div className="mt-3 max-w-[70ch] space-y-5 text-sm leading-relaxed">
              <p>{informe.resumen}</p>
              {informe.riesgos.length > 0 && (
                <div>
                  <h3 className="mb-1 text-[15px] font-semibold">Riesgos</h3>
                  <ul className="space-y-1">
                    {informe.riesgos.map((x, i) => (
                      <li key={i}>
                        <span className="font-semibold">{x.titulo}.</span> {x.porque}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <div>
                <h3 className="mb-1 text-[15px] font-semibold">Preguntas para la entrevista</h3>
                <ol className="list-decimal space-y-1 pl-5">
                  {informe.preguntas_entrevista.map((q, i) => (
                    <li key={i}>{q}</li>
                  ))}
                </ol>
              </div>
              {informe.mensaje_referente && (
                <div>
                  <h3 className="mb-1 text-[15px] font-semibold">Mensaje para pedir confirmación</h3>
                  <p className="whitespace-pre-wrap rounded-panel border border-rule bg-surface p-4">{informe.mensaje_referente}</p>
                  <button onClick={() => navigator.clipboard.writeText(informe.mensaje_referente!)} className={`mt-2 ${btn2}`}>
                    Copiar mensaje
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </>
  );
}

const NIVEL_VEREDICTO: Record<Tono, string> = {
  riesgo: "text-risk",
  revisar: "text-review",
  ok: "text-ok",
  ninguno: "text-none",
  pendiente: "text-ink",
};

export function Dato({ n, texto }: { n: number; texto: string }) {
  return (
    <div className="flex flex-col-reverse py-3.5">
      <dt className={tMeta}>{texto}</dt>
      <dd className={`${num} text-2xl font-medium`}>{n}</dd>
    </div>
  );
}

function LineaHallazgo({ h, notas }: { h: Hallazgo; notas: number[] }) {
  return (
    <li className="text-sm">
      <span className={`font-semibold ${NIVEL[h.nivel]}`}>{h.titulo}.</span> {h.detalle}
      {notas.map((n) => (
        <a key={n} href={`#fuente-${n}`} className={`${num} ml-0.5 align-super text-[11px] font-medium text-accent hover:underline`}>
          [{n}]
        </a>
      ))}
    </li>
  );
}

function Referentes({ refs, claims }: { refs: Referente[]; claims: CvClaims }) {
  return (
    <section aria-labelledby="confirmar" className="mt-7">
      <h2 id="confirmar" className={tSeccion}>
        Quién puede confirmarlo
      </h2>
      <ul className="mt-2 divide-y divide-rule rounded-panel border border-rule bg-surface">
        {refs.slice(0, 10).map((x) => (
          <li key={`${x.persona_id}-${x.etapa}`} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 px-5 py-3.5">
            <div className="min-w-0">
              <p className={`${tFila} break-words`}>
                {x.nombre} puede confirmar {x.empresa}
              </p>
              <p className={tMeta}>
                <span className={num}>{x.persona_id}</span> · {x.rol_actual} · coincidieron{" "}
                <span className={num}>{fecha(x.coincidencia)}</span> · etapa «{claims.experiencias[x.etapa]?.puesto}»
              </p>
              <p className={tMeta}>{x.detalle_via}</p>
            </div>
            <Etiqueta fuerte={x.via === "directa"}>{VIA[x.via]}</Etiqueta>
          </li>
        ))}
      </ul>
      {refs.length > 10 && (
        <p className={`mt-2 ${tMeta}`}>
          Y <span className={num}>{refs.length - 10}</span> más.
        </p>
      )}
    </section>
  );
}

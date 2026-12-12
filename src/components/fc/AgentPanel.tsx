"use client";
// The verification agent on the candidate's profile: every state it can be in (not set up, starting,
// queued, working, done, done from a saved run, failed) and, claim by claim, how it's going and what it
// did: each Nova lookup, web search and page it opened, its verdict, what it found and its sources.
// Live progress comes from lib/agente-progreso.ts; the final verdicts from the agent's answer.
import type { Perfil, Status } from "@/app/candidate-profile/data";
import { STATUS } from "@/app/candidate-profile/data";
import { Chip, etiquetaSeccion, Spinner, tarjeta, type Tono } from "@/components/ui";
import type { EstadoAgente, ResultadoLinea } from "@/lib/agente";
import type { PasoAgente, ProgresoLinea } from "@/lib/agente-progreso";

const TONO_STATUS: Record<Status, Tono> = { verified: "ok", partial: "revisar", false: "riesgo", unverified: "ninguno" };

const ICONO: Record<PasoAgente["tipo"], string> = { nova: "N", web: "⌕", pagina: "↗", nota: "•", error: "!" };

/** "+3:12": time since the run started. Relative, so server and browser render the same. */
function desde(inicio: string, en: string): string {
  const s = Math.max(0, Math.round((new Date(en).getTime() - new Date(inicio).getTime()) / 1000));
  return `+${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function duracion(a: string, b?: string): string | null {
  if (!b) return null;
  const min = Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000);
  return min < 1 ? "under a minute" : `${min} min`;
}

type Fase = "sin_agente" | "arrancando" | "en_cola" | "corriendo" | "listo" | "guardado" | "error";

function faseDe(agente: EstadoAgente | null | undefined, sinAgente: boolean): Fase {
  if (!agente) return sinAgente ? "sin_agente" : "arrancando";
  if (agente.estado === "listo") return agente.guardado ? "guardado" : "listo";
  return agente.estado;
}

/** Where one claim is: queued, waiting its turn, being checked, announced done, or settled with the final answer. */
function estadoLinea(fase: Fase, r: ResultadoLinea | undefined, p: ProgresoLinea | undefined): { texto: string; tono: Tono; girando?: boolean } {
  if (r) {
    if (r.status === "unverified" || !r.sources.length) return { texto: "No evidence found", tono: "ninguno" };
    return { texto: STATUS[r.status].label, tono: TONO_STATUS[r.status] };
  }
  if (fase === "en_cola" || fase === "arrancando") return { texto: "Queued", tono: "ninguno" };
  if (fase === "error") return { texto: "Not checked (agent failed)", tono: "ninguno" };
  if (fase === "listo" || fase === "guardado") return { texto: "Not answered", tono: "ninguno" };
  if (p?.estado === "hecha") return { texto: p.veredicto ? `Done · ${STATUS[p.veredicto].label}` : "Done", tono: p.veredicto ? TONO_STATUS[p.veredicto] : "pendiente" };
  if (p?.estado === "revisando") return { texto: "Checking now", tono: "pendiente", girando: true };
  return { texto: "Waiting its turn", tono: "ninguno" };
}

function Pasos({ pasos, inicio }: { pasos: PasoAgente[]; inicio: string }) {
  if (!pasos.length) return null;
  return (
    <ol className="flex flex-col gap-1">
      {pasos.map((p, k) => (
        <li key={k} className="flex items-baseline gap-2 text-[13px]">
          <span className="w-12 shrink-0 font-mono text-muted tabular-nums">{desde(inicio, p.en)}</span>
          <span aria-hidden className={`w-4 shrink-0 text-center font-mono ${p.tipo === "error" || p.ok === false ? "text-risk" : "text-muted"}`}>
            {ICONO[p.tipo]}
          </span>
          <span className={p.tipo === "error" || p.ok === false ? "text-risk" : "text-ink"}>
            {p.texto}
            {p.ok === false && p.tipo !== "error" ? ` (failed${p.motivo && p.motivo !== "error" ? `: ${p.motivo}` : ""})` : ""}
          </span>
        </li>
      ))}
    </ol>
  );
}

function Linea({
  id,
  perfil,
  agente,
  fase,
}: {
  id: string;
  perfil: Perfil | null;
  agente: EstadoAgente;
  fase: Fase;
}) {
  const ch = perfil?.checks[id];
  const r = agente.resultados?.find((x) => x.id === id);
  const p = agente.progreso?.lineas[id];
  const e = estadoLinea(fase, r, p);
  const item = perfil ? perfil.itemLabel[perfil.checkItem[id]] : null;
  const pasos = p?.pasos ?? [];
  const algo = pasos.length || r || p?.nota;
  const acciones = pasos.filter((x) => x.tipo === "nova" || x.tipo === "web" || x.tipo === "pagina").length;
  return (
    <li className="border-t border-rule first:border-t-0">
      <details className="group py-2" open={e.girando}>
        <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1">
          <span aria-hidden className="text-muted transition-transform group-open:rotate-90">›</span>
          <span className="min-w-0 flex-1 text-sm text-ink">
            {ch?.label ?? id}
            {item && <span className="text-muted"> · {item}</span>}
            {ch?.critical && <span className="ml-2 text-[12px] font-semibold text-review">Critical</span>}
          </span>
          {acciones > 0 && (
            <span className="text-[12px] text-muted tabular-nums">
              {acciones} {acciones === 1 ? "lookup" : "lookups"}
            </span>
          )}
          <Chip tono={e.tono}>{e.texto}</Chip>
        </summary>
        <div className="mt-2 flex flex-col gap-3 pl-6">
          {!algo && <p className="text-[13px] text-muted">Nothing yet: the agent hasn&apos;t reached this claim.</p>}
          {ch && (
            <p className="text-[13px] text-muted">
              CV says: <span className="text-ink">{ch.claimed}</span>
            </p>
          )}
          {pasos.length > 0 && (
            <div className="flex flex-col gap-1">
              <p className={etiquetaSeccion}>What it did</p>
              <Pasos pasos={pasos} inicio={agente.creado} />
            </div>
          )}
          {r && (
            <div className="flex flex-col gap-1.5">
              <p className={etiquetaSeccion}>Verdict</p>
              {r.found && <p className="text-[13px] text-ink">{r.found}</p>}
              {!!r.method.length && (
                <ul className="list-disc pl-5 text-[13px] text-muted">
                  {r.method.map((m, k) => (
                    <li key={k}>{m}</li>
                  ))}
                </ul>
              )}
              {r.sources.length > 0 ? (
                <ul className="flex flex-col gap-0.5 text-[13px]">
                  {r.sources.map((s, k) => (
                    <li key={k}>
                      <span className="text-muted">{s.kind} · </span>
                      <span className="font-medium text-ink">{s.name}</span>
                      <span className="text-muted"> — {s.detail}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[13px] text-muted">No source, so it doesn&apos;t change the profile.</p>
              )}
              {r.status !== "unverified" && r.sources.length > 0 && <p className="text-[12px] text-muted">Confidence {r.confidence}% · applied to the profile.</p>}
            </div>
          )}
        </div>
      </details>
    </li>
  );
}

export function AgentPanel({ agente, perfil, sinAgente }: { agente: EstadoAgente | null | undefined; perfil: Perfil | null; sinAgente: boolean }) {
  const fase = faseDe(agente, sinAgente);
  const ids = agente?.lineas ?? [];
  const n = ids.length;
  const resultados = agente?.resultados ?? [];
  const conEvidencia = resultados.filter((r) => r.status !== "unverified" && r.sources.length).length;
  const prog = agente?.progreso;
  const hechas = ids.filter((id) => resultados.some((r) => r.id === id) || prog?.lineas[id]?.estado === "hecha").length;
  const porStatus = (s: Status) => resultados.filter((r) => r.status === s && r.sources.length).length;
  const asentadas = perfil ? perfil.checkOrder.filter((id) => !id.startsWith("pub-") && !ids.includes(id)).length : 0;

  const titular: Record<Fase, string> = {
    sin_agente: "Verification agent isn't set up here. The profile shows what our data found.",
    arrancando: "Verification agent: starting…",
    en_cola: `Verification agent: queued behind other CVs being checked (Nova limits how many run at once). It starts on its own.`,
    corriendo: `Verification agent: checking ${n} claims on the web and in Nova Recruiter. ${hechas} of ${n} done.`,
    listo: n === 0 ? "Verification agent: nothing left to check, our data settled every claim." : `Verification agent: done. Evidence for ${conEvidencia} of ${n} claims.`,
    guardado: `Verification agent: showing a saved run. Evidence for ${conEvidencia} of ${n} claims.`,
    error: `Verification agent: ${agente?.error ?? "it failed"}. The profile shows what our data found.`,
  };
  const girando = fase === "arrancando" || fase === "en_cola" || fase === "corriendo";
  // Once it is over its findings are in the profile: the panel shows only while it works, or if it failed.
  if ((["listo", "guardado", "sin_agente"] as Fase[]).includes(fase)) return null;

  if (fase === "sin_agente") {
    return <p className="mx-auto mt-4 w-full max-w-6xl px-6 text-sm text-muted" role="status">{titular.sin_agente}</p>;
  }

  // Once it's done its findings are in the profile below: one line, and what it did a click away.
  const terminado = fase === "listo" || fase === "guardado";
  const meta = [
    n ? `${n} claims sent` : null,
    asentadas ? `${asentadas} settled by our own data` : null,
    prog ? `${prog.llamadas} lookups` : null,
    prog?.limitado ? `Nova rate-limited ${prog.limitado}×` : null,
    prog?.errores ? `${prog.errores} failed calls` : null,
    agente && (terminado || fase === "error") && duracion(agente.creado, agente.terminado) ? `took ${duracion(agente.creado, agente.terminado)}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const detalle = (
    <>
      {meta && <p className="text-[13px] text-muted">{meta}</p>}
      {fase === "guardado" && (
        <p className="text-[13px] text-review">
          {agente?.motivoGuardado ? `The live run failed (${agente.motivoGuardado}), so this is the run saved for this CV.` : "This CV opens with the run saved for it (Plan B), not a live session."}
        </p>
      )}

      {n > 0 && agente && (
        <details open={fase === "corriendo" || terminado}>
          <summary className="cursor-pointer text-sm font-medium text-accent">Claim by claim: what it is doing and what it found</summary>
          <ul className="mt-2 flex flex-col">
            {ids.map((id) => (
              <Linea key={id} id={id} perfil={perfil} agente={agente} fase={fase} />
            ))}
          </ul>
        </details>
      )}

      {agente && (agente.etapas?.length ?? 0) > 0 && (
        <div className="flex flex-col gap-1 text-[13px]">
          <p className={etiquetaSeccion}>Ex-colleagues looked for in Nova</p>
          {agente.etapas!.map((e) => {
            const suyos = (agente.colegas ?? []).filter((c) => c.etapa === e);
            const empresa = perfil?.itemLabel[`e${e}`] ?? `stage ${e + 1}`;
            return (
              <p key={e} className="text-muted">
                <span className="text-ink">{empresa}:</span>{" "}
                {suyos.length
                  ? suyos.map((c) => `${c.nombre}${c.rol_en_empresa ? ` (${c.rol_en_empresa})` : ""}`).join(", ")
                  : terminado
                    ? "nobody found who overlapped"
                    : "looking…"}
              </p>
            );
          })}
        </div>
      )}

      {prog && prog.actividad.length > 0 && agente && (
        <details>
          <summary className="cursor-pointer text-[13px] font-medium text-muted">All activity ({prog.actividad.length})</summary>
          <div className="mt-2">
            <Pasos pasos={prog.actividad} inicio={agente.creado} />
          </div>
        </details>
      )}
    </>
  );

  return (
    <section className="w-full" aria-labelledby="agent-panel">
      <div className={`${tarjeta} flex flex-col gap-3 ${terminado ? "px-4 py-3" : "p-4"}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="agent-panel" className="flex min-w-0 items-center gap-2 text-sm font-semibold text-ink" role="status">
            {girando && <Spinner />}
            {titular[fase]}
          </h2>
          {resultados.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {(["verified", "partial", "false"] as const).map((s) =>
                porStatus(s) ? (
                  <Chip key={s} tono={TONO_STATUS[s]}>
                    {porStatus(s)} {STATUS[s].short.toLowerCase()}
                  </Chip>
                ) : null,
              )}
              {n - conEvidencia > 0 && <Chip tono="ninguno">{n - conEvidencia} without evidence</Chip>}
            </div>
          )}
        </div>
        {terminado ? (
          n > 0 || meta ? (
            <details>
              <summary className="cursor-pointer text-[13px] font-medium text-accent">See what the agent did</summary>
              <div className="mt-3 flex flex-col gap-3">{detalle}</div>
            </details>
          ) : null
        ) : (
          detalle
        )}
      </div>
    </section>
  );
}

/** The claims the agent was given, one per row, each opening to what it did and what it found (flow tab). */
export function AgentClaims({ agente, perfil, sinAgente }: { agente: EstadoAgente; perfil: Perfil | null; sinAgente: boolean }) {
  const fase = faseDe(agente, sinAgente);
  return (
    <ul className="flex flex-col">
      {agente.lineas.map((id) => (
        <Linea key={id} id={id} perfil={perfil} agente={agente} fase={fase} />
      ))}
    </ul>
  );
}

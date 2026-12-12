"use client";
// Candidate profile within a position. Interim version (a teammate is designing the final one): what the
// position needs validated for this person, then the full check.
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { Resultado } from "@/components/CheckResult";
import { Aviso, btn2, Cargando, Chip, ChipPrioridad, ChipVeredicto, Miga, tarjeta, type Tono } from "@/components/ui";
import type { Informe } from "@/lib/claude";
import { api, usePosicion } from "@/lib/client";
import { prioridad, type EstadoRequisito } from "@/lib/priority";

const ESTADO_REQ: Record<EstadoRequisito, { tono: Tono; texto: string }> = {
  confirmado: { tono: "ok", texto: "Confirmado" },
  por_confirmar: { tono: "revisar", texto: "Por confirmar" },
  en_duda: { tono: "riesgo", texto: "En duda" },
  sin_respaldo: { tono: "ninguno", texto: "No lo menciona" },
};

export function FichaCandidato() {
  const { id, cid } = useParams<{ id: string; cid: string }>();
  const { posicion, error } = usePosicion(id);
  const [informe, setInforme] = useState<Informe | null>(null);
  const [informeEstado, setInformeEstado] = useState<"idle" | "cargando" | "error">("idle");
  const c = posicion?.candidatos.find((x) => x.id === cid);
  const pr = useMemo(() => (c && posicion ? prioridad(c, posicion.requisitos) : null), [c, posicion]);

  if (error) return <main className="mx-auto w-full max-w-6xl px-4 pt-8 sm:px-7"><Aviso>{error}</Aviso></main>;
  if (!posicion) return <Cargando />;
  if (!c || !pr) return <main className="mx-auto w-full max-w-6xl px-4 pt-8 sm:px-7"><Aviso>Ese candidato no existe.</Aviso></main>;

  async function pedirInforme() {
    setInformeEstado("cargando");
    try {
      setInforme(await api<Informe>("/api/report", { method: "POST", json: { claims: c!.claims, resultado: c!.resultado } }));
      setInformeEstado("idle");
    } catch {
      setInformeEstado("error");
    }
  }

  const mentiras =
    c.mentiras && c.resultado
      ? c.mentiras.map((m) => ({
          ...m,
          pillada: c.resultado!.hallazgos.some(
            (h) => (h.nivel === "alerta" || h.nivel === "aviso") && m.detectadaPor.includes(h.codigo) && (m.etapa === null || h.etapa === m.etapa),
          ),
        }))
      : null;

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 pb-14 pt-5 sm:px-7">
      <div className="flex flex-col gap-2.5">
        <Miga pasos={[{ href: "/", texto: "Posiciones" }, { href: `/positions/${id}`, texto: posicion.titulo }, { texto: c.nombre }]} />
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-[32px] font-bold tracking-[-0.025em] leading-tight">{c.nombre}</h1>
          <ChipPrioridad nivel={pr.nivel} />
          {c.resultado && <ChipVeredicto veredicto={c.resultado.veredicto} />}
        </div>
        {c.titular && <p className="text-[15px] text-muted">{[c.titular, c.ciudad].filter(Boolean).join(" · ")}</p>}
      </div>

      {c.estado !== "listo" || !c.claims || !c.resultado ? (
        <Aviso tono="revisar">{c.error ?? "Este CV aún no está comprobado. Compruébalo desde la posición."}</Aviso>
      ) : (
        <>
          {posicion.requisitos.length > 0 && (
            <section aria-labelledby="validar" className={`${tarjeta} flex flex-col gap-3 p-5`}>
              <div className="flex flex-col gap-1">
                <h2 id="validar" className="text-lg font-bold">
                  Qué validar para {posicion.titulo}
                </h2>
                <p className="text-sm text-ink">{pr.siguiente}</p>
              </div>
              <ul className="flex flex-col divide-y divide-rule">
                {pr.coberturas.map((x) => (
                  <li key={x.requisito.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="text-sm font-semibold">
                        {x.requisito.texto}
                        {!x.requisito.critico && <span className="font-normal text-muted"> · valorable</span>}
                      </span>
                      <span className="text-[13px] text-muted">{x.motivo}</span>
                      {x.etapas.length > 0 && (
                        <span className="text-[13px] text-muted">
                          Lo respalda: {x.etapas.map((i) => `${c.claims!.experiencias[i].puesto} en ${c.claims!.experiencias[i].empresa}`).join("; ")}
                        </span>
                      )}
                      {x.referente && x.estado !== "confirmado" && (
                        <span className="text-[13px] text-ink">
                          Puede confirmarlo {x.referente.nombre}, {x.referente.rol_actual.toLowerCase()}: coincidieron en {x.referente.empresa} ({x.referente.coincidencia})
                        </span>
                      )}
                    </div>
                    <Chip tono={ESTADO_REQ[x.estado].tono}>{ESTADO_REQ[x.estado].texto}</Chip>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {informeEstado === "idle" && !informe && (
            <button onClick={pedirInforme} className={`${btn2} max-w-full self-start whitespace-normal! py-2 text-left`}>
              Pedir a Claude resumen, preguntas de entrevista y mensaje al referente
            </button>
          )}

          <Resultado
            r={{ claims: c.claims, resultado: c.resultado, extraccion: c.fuente === "ejemplo" ? "demo" : "claude" }}
            segundos={null}
            mentiras={mentiras}
            informe={informe}
            informeEstado={informeEstado === "idle" && !informe ? "sin_pedir" : informeEstado}
          />
        </>
      )}
    </main>
  );
}

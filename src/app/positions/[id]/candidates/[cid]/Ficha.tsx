"use client";
// The candidate profile (teammate's screen) plus the reference check under it: "Ask referees" sends
// the messages, each one can get a simulated reply or one typed by someone in the room, and the
// profile above updates with what they said. See lib/referentes.ts.
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CandidateProfile, type Miga } from "@/app/candidate-profile/CandidateProfile";
import type { Perfil } from "@/app/candidate-profile/data";
import { AgentPanel } from "@/components/fc/AgentPanel";
import { EnCurso, FlujoVerificacion } from "@/components/fc/FlujoVerificacion";
import { Aviso, btn1, btn2, campo, Chip, Spinner, tarjeta, type Tono } from "@/components/ui";
import { agenteSimulado, lineasSimuladas } from "@/lib/agente-simulado";
import { guardarCandidatos } from "@/lib/copy";
import type { Autocomprobado, CandidatoPos } from "@/lib/positions";
import type { Clasificacion, ContactoRef } from "@/lib/referentes";

const CLASIF: Record<Clasificacion, { texto: string; tono: Tono }> = {
  confirma: { texto: "Confirms", tono: "ok" },
  matiza: { texto: "Qualifies", tono: "revisar" },
  contradice: { texto: "Contradicts", tono: "riesgo" },
  no_sabe: { texto: "Doesn't know", tono: "ninguno" },
};

/** When this tab started the simulated run for a candidate (kept across reloads). */
function inicioSimulacion(cid: string): string {
  const clave = `fc-simulacion-${cid}`;
  const guardado = sessionStorage.getItem(clave);
  if (guardado) return guardado;
  const ahora = new Date().toISOString();
  sessionStorage.setItem(clave, ahora);
  return ahora;
}

export function Ficha({
  posId,
  candidato: inicial,
  perfil: perfilInicial,
  migas,
}: {
  posId: string;
  candidato: CandidatoPos;
  perfil: Perfil;
  migas: Miga[];
}) {
  const [candidato, setCandidato] = useState(inicial);
  // Just uploaded (?flujo=1): open on the flow, to watch the check as it happens.
  const recienSubido = useSearchParams().get("flujo") === "1";
  const [perfil, setPerfil] = useState(perfilInicial);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function enviar(
    cuerpo:
      | { accion: "preguntar" }
      | { accion: "reintentar"; contactoId: string }
      | { accion: "email"; contactoId: string; direccion: string }
      | { accion: "llamar"; contactoId: string },
  ) {
    setOcupado("contactoId" in cuerpo ? cuerpo.contactoId : cuerpo.accion);
    setError(null);
    try {
      const r = await fetch(`/api/positions/${posId}/candidates/${candidato.id}/referees`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...cuerpo, candidato }),
      });
      const d = (await r.json()) as { candidato?: CandidatoPos; perfil?: Perfil | null; error?: string };
      if (!r.ok || !d.candidato) throw new Error(d.error ?? "Something went wrong.");
      setCandidato(d.candidato);
      if (d.perfil) setPerfil(d.perfil);
      guardarCandidatos(posId, [d.candidato]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(null);
    }
  }

  // The verification agent starts on its own when the profile opens, and we keep reading it while it works.
  const ultimo = useRef(candidato);
  useEffect(() => {
    ultimo.current = candidato;
  }, [candidato]);
  const [sinAgente, setSinAgente] = useState(false);
  const agente = candidato.agente;
  // The agent only has work when our records left claims open; with none, there's nothing to start or show.
  const necesitaAgente = lineasSimuladas(perfil).length > 0;
  // A CV that just came in (the upload sends here with ?flujo=1, or it's minutes old): only then is a check
  // that hasn't started shown as starting, or simulated when the real agent can't run. An older CV already
  // has its result: it isn't played again.
  const [reciente] = useState(() => recienSubido || Date.now() - new Date(inicial.creado).getTime() < 15 * 60_000);
  const agenteVivo = !sinAgente && (agente ? agente.estado === "corriendo" || agente.estado === "en_cola" : necesitaAgente);
  useEffect(() => {
    if (!agenteVivo) return;
    let vivo = true;
    const t = setTimeout(
      async () => {
        try {
          const r = await fetch(`/api/positions/${posId}/candidates/${ultimo.current.id}/agente`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ candidato: ultimo.current }),
          });
          const d = (await r.json()) as { candidato?: CandidatoPos; perfil?: Perfil | null; error?: string };
          if (!vivo) return;
          if (r.status === 503 || !r.ok || !d.candidato) {
            setSinAgente(true);
            return;
          }
          setCandidato(d.candidato);
          if (d.perfil) setPerfil(d.perfil);
          guardarCandidatos(posId, [d.candidato]);
        } catch {
          if (vivo) setSinAgente(true);
        }
      },
      agente ? 6000 : 0,
    );
    return () => {
      vivo = false;
      clearTimeout(t);
    };
  }, [agenteVivo, agente, posId]);

  // When the real agent can't start here, a simulated run is played instead (lib/agente-simulado.ts), so the
  // flow can still be shown: same steps, on a clock, marked as simulated and with no evidence. Its start is
  // kept for the tab, so a reload carries on where it was.
  const simular = (sinAgente || agente?.estado === "error") && necesitaAgente && reciente;
  const [simulacion, setSimulacion] = useState<{ inicio: string; ahora: number } | null>(null);
  useEffect(() => {
    if (!simular) return;
    const tic = () =>
      setSimulacion((s) => ({ inicio: s?.inicio ?? inicioSimulacion(candidato.id), ahora: Date.now() }));
    const t = setInterval(tic, 600);
    return () => clearInterval(t);
  }, [simular, candidato.id]);
  const simulado = simular && simulacion ? agenteSimulado(perfil, simulacion.inicio, simulacion.ahora) : null;
  const simulando = simular && (!simulado || simulado.estado !== "listo");
  /** What the screen shows of the agent: the real one, or the simulated run. */
  const agenteVista = simulado ?? agente;
  // Shown as running: an agent that is really working, one about to start on a new CV, or the simulated run.
  const pendiente = (agente ? agenteVivo : agenteVivo && reciente) || simulando;

  // After approving, the referees' addresses are looked up (contacts agent): keep reading until it's done.
  const buscandoEmails = candidato.emails?.estado === "corriendo";
  useEffect(() => {
    if (!buscandoEmails) return;
    let vivo = true;
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`/api/positions/${posId}/candidates/${ultimo.current.id}/referees`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ accion: "emails", candidato: ultimo.current }),
        });
        const d = (await r.json()) as { candidato?: CandidatoPos; perfil?: Perfil | null };
        if (!vivo || !r.ok || !d.candidato) return;
        setCandidato(d.candidato);
        if (d.perfil) setPerfil(d.perfil);
        guardarCandidatos(posId, [d.candidato]);
      } catch {
        // try again on the next round
      }
    }, 6000);
    return () => {
      vivo = false;
      clearTimeout(t);
    };
  }, [buscandoEmails, candidato.emails, posId]);

  // Referees can answer by themselves through their link (lib/testigo.ts): while any is awaited, check now and then.
  // During a phone call (lib/llamada.ts) more often, so the answers show soon after they hang up.
  const enLlamada = (candidato.referentes ?? []).some((ct) => ct.estado === "enviado" && ct.llamada?.estado === "llamando");
  const esperandoTestigo = !buscandoEmails && (enLlamada || (candidato.referentes ?? []).some((ct) => ct.estado === "enviado" && ct.enlace));
  useEffect(() => {
    if (!esperandoTestigo) return;
    let vivo = true;
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`/api/positions/${posId}/candidates/${ultimo.current.id}/referees`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ accion: "actualizar", candidato: ultimo.current }),
        });
        const d = (await r.json()) as { candidato?: CandidatoPos; perfil?: Perfil | null };
        if (!vivo || !r.ok || !d.candidato) return;
        setCandidato(d.candidato);
        if (d.perfil) setPerfil(d.perfil);
        guardarCandidatos(posId, [d.candidato]);
      } catch {
        // try again on the next round
      }
    }, enLlamada ? 4000 : 10000);
    return () => {
      vivo = false;
      clearTimeout(t);
    };
  }, [esperandoTestigo, enLlamada, candidato.referentes, posId]);

  const contactos = candidato.referentes ?? [];
  const actual = candidato.claims?.experiencias.find((x) => !x.fin)?.empresa;

  // Who the reference check would ask, worked out by the server. While the agent works it can still change
  // (it settles claims, and finds ex-colleagues in Nova), so nothing is decided until it's done.
  const plan = perfil.referentes;
  const preguntados = contactos.some((ct) => ct.estado !== "borrador");
  const nadaQuePreguntar = (!!candidato.referentes && !contactos.length) || (!pendiente && !preguntados && plan?.aPreguntar === 0);
  // Critical claims we couldn't verify go to referees on their own: the recruiter doesn't have to press anything.
  const automatico = !preguntados && !!plan?.criticos && plan.aPreguntar > 0;
  const lanzado = useRef(false);
  useEffect(() => {
    if (!automatico || pendiente || candidato.referentes || lanzado.current) return;
    lanzado.current = true;
    void enviar({ accion: "preguntar" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [automatico, pendiente, candidato.referentes]);

  const repliedCount = contactos.filter((ct) => ct.estado === "respondido").length;
  const askedCount = contactos.filter((ct) => ct.estado !== "borrador").length;
  const esperandoRespuestas = contactos.some((ct) => ct.estado === "enviado");
  const refereesLabel =
    repliedCount > 0 ? `${repliedCount} replied` : askedCount > 0 ? `${askedCount} waiting` : contactos.length > 0 ? `${contactos.length}` : undefined;

  const refereesPanel = (
    <section aria-labelledby="referees" className={`${tarjeta} flex flex-col gap-4 p-5`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex max-w-2xl flex-col gap-1">
          <h2 id="referees" className="text-lg font-semibold text-ink">
            Reference check
          </h2>
          <p className="text-sm text-muted">
            People who worked with them, invited to a short conversation with our assistant about what the records couldn&apos;t
            confirm. Nobody at {actual ? <strong>{actual}</strong> : "their current company"} is ever contacted,
            and the invitation never says which company or role is hiring.
          </p>
        </div>
        {/* Only when there is someone to ask about something, and it isn't going out on its own. */}
        {!nadaQuePreguntar && !preguntados && (!automatico || (!!error && !ocupado)) && (
          <button
            type="button"
            className={btn1}
            disabled={!!ocupado || pendiente}
            title={pendiente ? "Wait for the agent: it is also finding ex-colleagues in Nova." : undefined}
            onClick={() => enviar({ accion: "preguntar" })}
          >
            {ocupado === "preguntar" && <Spinner />}
            {contactos.length ? "Ask again" : "Ask referees"}
          </button>
        )}
      </div>

      {error && <Aviso>{error}</Aviso>}

      {buscandoEmails && (
        <p className="flex items-center gap-2 text-sm text-muted">
          <Spinner /> Looking up the referees&apos; email addresses in Nova…
        </p>
      )}

      {automatico && !error && (
        <p className="flex items-center gap-2 text-sm text-muted">
          {(pendiente || ocupado === "preguntar") && <Spinner />}
          {pendiente
            ? "Some critical claims are still open: if the agent can't confirm them, we'll ask referees as soon as it finishes."
            : "Asking referees about the critical claims we couldn't verify…"}
        </p>
      )}

      {nadaQuePreguntar && (
        <p className="text-sm text-muted">
          Nothing to ask: every open claim is either confirmed by data, at the current company, or at a stage with nobody who
          overlapped. They go to the interview questions.
        </p>
      )}

      {contactos.length > 0 && (
        <ul className="flex flex-col">
          {contactos.map((ct) => (
            <Referente
              key={ct.id}
              ct={ct}
              ocupado={ocupado === ct.id}
              bloqueado={!!ocupado}
              buscandoEmail={buscandoEmails}
              onReintentar={() => enviar({ accion: "reintentar", contactoId: ct.id })}
              onEmail={(direccion) => enviar({ accion: "email", contactoId: ct.id, direccion })}
                  onLlamar={() => enviar({ accion: "llamar", contactoId: ct.id })}
            />
          ))}
        </ul>
      )}
    </section>
  );

  return (
    <>
      <CandidateProfile
        perfil={perfil}
        migas={migas}
        posId={posId}
        candId={candidato.id}
        referencias={repliedCount > 0 ? "replied" : askedCount > 0 ? "asked" : "none"}
        // While it works, one line under the name says what it is doing and the detail is in the flow tab:
        // the agent's panel only shows if the real agent failed and there's no simulated run in its place.
        agentBanner={agente?.estado === "error" && !simular ? <AgentPanel agente={agente} perfil={perfil} sinAgente={sinAgente} /> : undefined}
        refereesSection={refereesPanel}
        refereesLabel={refereesLabel}
        abrirEnFlujo={pendiente || recienSubido}
        flujo={(onSelect) => (
          <FlujoVerificacion
            perfil={perfil}
            agente={agenteVista}
            sinAgente={sinAgente && !simulado}
            contactos={contactos}
            pendiente={pendiente}
            buscandoEmails={buscandoEmails}
            escribiendo={ocupado === "preguntar"}
            onSelect={onSelect}
            // The beads only play for a CV that was just checked, and only the first time its profile is opened.
            clave={reciente ? `${posId}/${candidato.id}` : undefined}
          />
        )}
        // While anything is still running (the agent, finding emails, writing to referees, or referees who
        // haven't answered yet) the summary gives way to one live line; pressing it unfolds the flow.
        enCurso={
          pendiente || buscandoEmails || ocupado === "preguntar" || esperandoRespuestas
            ? (alternar, abierto) => (
                <EnCurso
                  agente={agenteVista}
                  fase={pendiente ? undefined : buscandoEmails ? "emails" : ocupado === "preguntar" ? "escribiendo" : "esperando"}
                  detalle={!pendiente && !buscandoEmails && ocupado !== "preguntar" ? `${repliedCount} of ${askedCount} answered` : undefined}
                  onAlternar={alternar}
                  abierto={abierto}
                />
              )
            : undefined
        }
      />
      {candidato.autocomprobado && <VidaLaboral a={candidato.autocomprobado} />}
    </>
  );
}

const iniciales = (n: string) =>
  n
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

const PASTILLA = {
  ok: "bg-ok-tint text-ok",
  espera: "bg-none-tint text-muted",
  mal: "bg-risk-tint text-risk",
} as const;

/**
 * One referee: who they are, and what they answered in their conversation with the assistant. An invitation
 * that wasn't delivered can be tried again, and one with no address found (or a wrong one) can get one typed in.
 * When we have their number, the assistant also calls them, on its own: the answers arrive the same way when they hang up.
 */
function Referente({
  ct,
  ocupado,
  bloqueado,
  buscandoEmail,
  onReintentar,
  onEmail,
  onLlamar,
}: {
  ct: ContactoRef;
  ocupado: boolean;
  bloqueado: boolean;
  buscandoEmail: boolean;
  onReintentar: () => void;
  onEmail: (direccion: string) => void;
  onLlamar: () => void;
}) {
  const [direccion, setDireccion] = useState("");
  const [editando, setEditando] = useState(false);
  const llamada = ct.llamada;
  const llamando = llamada?.estado === "llamando";
  const sinLlamada = llamada?.estado === "sin_respuesta" || llamada?.estado === "fallida";
  const respondido = ct.estado === "respondido" && ct.respuesta;
  const sinEnviar = ct.envio?.estado === "en_bandeja" || ct.envio?.estado === "fallido";
  const sinDireccion = !respondido && !buscandoEmail && ct.envio?.estado === "esperando_email" && !ct.email?.direccion;
  const pedirDireccion = !respondido && ct.envio?.estado !== "enviado" && (sinDireccion || editando);
  const estado = respondido
    ? { clase: PASTILLA.ok, texto: llamada?.estado === "terminada" ? "Answered on the phone" : "Answered" }
    : llamando
      ? { clase: PASTILLA.espera, texto: "On the phone" }
      : sinLlamada
        ? { clase: PASTILLA.mal, texto: llamada!.estado === "fallida" ? "Call failed" : "Didn't pick up" }
        : sinEnviar
      ? { clase: PASTILLA.mal, texto: "Invitation not delivered" }
      : sinDireccion
        ? { clase: PASTILLA.mal, texto: "No email address found" }
        : { clase: PASTILLA.espera, texto: "Invited · waiting" };
  return (
    <li className="flex flex-col gap-4 border-t border-rule py-5 first:border-0 first:pt-1 last:pb-1">
      <div className="flex flex-wrap items-center gap-4">
        <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-none-tint text-sm font-semibold text-ink">
          {iniciales(ct.referente.nombre)}
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="text-[15px] font-semibold text-ink">{ct.referente.nombre}</span>
          <span className="text-[13px] text-muted">
            {ct.referente.rol_actual} · worked with them at {ct.empresa} ({ct.referente.coincidencia})
          </span>
        </div>
        <span className={`rounded-full px-3 py-1 text-[13px] font-semibold ${estado.clase}`}>{estado.texto}</span>
      </div>

      {respondido ? (
        <div className="flex flex-col gap-3 sm:pl-[60px]">
          <ul className="flex flex-col gap-2.5">
            {ct.preguntas.map((p) =>
              p.respuesta ? (
                <li key={p.checkId} className="flex flex-col gap-1 rounded-control bg-none-tint px-4 py-3 text-sm">
                  <span className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-muted">{p.afirmacion}</span>
                    <Chip tono={CLASIF[p.respuesta.clasificacion].tono}>{CLASIF[p.respuesta.clasificacion].texto}</Chip>
                  </span>
                  <span className="text-ink">“{p.respuesta.cita}”</span>
                </li>
              ) : null,
            )}
          </ul>
          <details className="text-sm">
            <summary className="cursor-pointer font-medium text-accent">
              {llamada?.estado === "terminada" ? "Read the whole call" : "Read the whole conversation"}
            </summary>
            <blockquote className="mt-2 whitespace-pre-wrap border-l-2 border-rule pl-3 text-ink">{ct.respuesta!.texto}</blockquote>
          </details>
        </div>
      ) : (
        <p className="text-sm text-muted sm:pl-[60px]" role={llamando ? "status" : undefined}>
          {llamando
            ? `The assistant is calling ${ct.referente.nombre.split(" ")[0]} (${llamada!.a}) and has e-mailed them too. Their answers appear here when they hang up. `
            : sinLlamada
              ? `${llamada!.motivo ?? "The call didn't work."} You can call again, or wait for them to answer through the e-mail. `
              : sinEnviar
            ? `The e-mail could not be sent${ct.envio?.error ? ` (${ct.envio.error})` : ""}. `
            : sinDireccion
              ? "We couldn't find their e-mail address. Type it below and the invitation goes out. "
              : "Their answers will appear here as soon as they finish talking to the assistant. "}
          {ct.email?.direccion && !respondido && <span>Address: {ct.email.direccion}{ct.email.fuente === "manual" ? " (typed by you)" : ""}. </span>}
          {ct.enlace && (
            <a className="font-medium text-accent hover:underline" href={ct.enlace} target="_blank" rel="noreferrer">
              Their conversation link
            </a>
          )}
        </p>
      )}

      {!respondido && (sinEnviar || pedirDireccion || sinLlamada || (!buscandoEmail && ct.envio && ct.envio.estado !== "enviado")) && (
        <div className="flex flex-wrap items-center gap-2 sm:pl-[60px]">
          {sinEnviar && (
            <button type="button" className={btn2} disabled={bloqueado} onClick={onReintentar}>
              {ocupado && !pedirDireccion && <Spinner />} Try again
            </button>
          )}
          {pedirDireccion ? (
            <form
              className="flex flex-wrap items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (direccion.trim()) onEmail(direccion.trim());
                setEditando(false);
              }}
            >
              <label className="sr-only" htmlFor={`email-${ct.id}`}>
                {ct.referente.nombre}&apos;s e-mail address
              </label>
              <input
                id={`email-${ct.id}`}
                type="email"
                className={`${campo} w-72`}
                placeholder="name@company.com"
                value={direccion}
                onChange={(e) => setDireccion(e.target.value)}
              />
              <button type="submit" className={btn2} disabled={bloqueado || !direccion.trim()}>
                {ocupado && <Spinner />} Use this address
              </button>
            </form>
          ) : (
            !buscandoEmail &&
            ct.envio &&
            ct.envio.estado !== "enviado" && (
              <button type="button" className={btn2} disabled={bloqueado} onClick={() => setEditando(true)}>
                Change address
              </button>
            )
          )}
          {sinLlamada && (
            <button type="button" className={btn2} disabled={bloqueado} onClick={onLlamar}>
              {ocupado && <Spinner />} Call again
            </button>
          )}
        </div>
      )}
    </li>
  );
}

// ---------- applied from their own account ----------
const ESTADO_VIDA: Record<Autocomprobado["lineas"][number]["estado"], { texto: string; tono: Tono }> = {
  verificada: { texto: "Matches the report", tono: "ok" },
  matizada: { texto: "Different dates", tono: "revisar" },
  pendiente: { texto: "Not on the report", tono: "ninguno" },
};

/** How the applicant's CV compared with their Social Security work-life report, which they checked before applying. */
function VidaLaboral({ a }: { a: Autocomprobado }) {
  const fecha = new Date(a.en).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  return (
    <section className="mx-auto w-full max-w-4xl px-4 pb-6 sm:px-7" aria-labelledby="vida-laboral">
      <div className={`${tarjeta} flex flex-col gap-3 p-5`}>
        <div className="flex max-w-2xl flex-col gap-1">
          <h2 id="vida-laboral" className="text-lg font-semibold text-ink">
            Work-life report
          </h2>
          <p className="text-sm text-muted">
            {a.vidaLaboral
              ? `They applied from their own account and checked their CV against their Social Security work-life report on ${fecha}. We only keep how each job compared, not the report.`
              : `They applied from their own account on ${fecha} without adding their Social Security work-life report.`}
          </p>
        </div>
        {a.vidaLaboral && (
          <ul className="divide-y divide-rule border-t border-rule">
            {a.lineas.map((l, i) => (
              <li key={i} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-3">
                <div className="min-w-0 flex-1 basis-64">
                  <p className="text-[15px] font-semibold text-ink">
                    {l.titulo} <span className="font-normal text-muted">· {l.empresa}</span>
                  </p>
                  <p className="text-[13px] text-muted">
                    CV: {l.cv}
                    {l.registro && ` · Report: ${l.registro}`}
                  </p>
                </div>
                <Chip tono={ESTADO_VIDA[l.estado].tono}>{ESTADO_VIDA[l.estado].texto}</Chip>
              </li>
            ))}
          </ul>
        )}
        <p className="text-[13px] text-muted">Internships, work abroad and some freelance work never appear on the report, so a job missing from it isn&apos;t a contradiction.</p>
      </div>
    </section>
  );
}

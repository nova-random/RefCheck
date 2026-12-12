"use client";
// The candidate profile (teammate's screen) plus the reference check under it: "Ask referees" sends
// the messages, each one can get a simulated reply or one typed by someone in the room, and the
// profile above updates with what they said. See lib/referentes.ts.
import { useEffect, useRef, useState } from "react";
import { CandidateProfile, type Miga } from "@/app/candidate-profile/CandidateProfile";
import type { Perfil } from "@/app/candidate-profile/data";
import { Aviso, btn1, btn2, campo, Chip, Etiqueta, etiquetaSeccion, Spinner, tarjeta, type Tono } from "@/components/ui";
import { guardarCandidatos } from "@/lib/copy";
import { cuerpoConEnlace } from "@/lib/correo";
import type { CandidatoPos } from "@/lib/positions";
import type { Clasificacion, ContactoRef } from "@/lib/referentes";

const CLASIF: Record<Clasificacion, { texto: string; tono: Tono }> = {
  confirma: { texto: "Confirms", tono: "ok" },
  matiza: { texto: "Qualifies", tono: "revisar" },
  contradice: { texto: "Contradicts", tono: "riesgo" },
  no_sabe: { texto: "Doesn't know", tono: "ninguno" },
};

const FUENTE_EMAIL: Record<NonNullable<ContactoRef["email"]>["fuente"], string> = {
  nova: "Nova Recruiter",
  web: "the web",
  deducido: "deduced",
};

const ENVIO: Record<NonNullable<ContactoRef["envio"]>["estado"], { texto: (a?: string) => string; tono: Tono }> = {
  esperando_email: { texto: () => "Waiting for email", tono: "revisar" },
  en_bandeja: { texto: () => "In outbox – not sent", tono: "ninguno" },
  enviado: { texto: (a) => (a ? `Sent to ${a}` : "Sent"), tono: "ok" },
  fallido: { texto: () => "Failed", tono: "riesgo" },
};

const VIA: Record<ContactoRef["referente"]["via"], string> = {
  directa: "Knows the candidate",
  dos_saltos: "Two steps away",
  sin_camino: "Overlapped, no known link",
};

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
  const [perfil, setPerfil] = useState(perfilInicial);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [quitar, setQuitar] = useState<string[]>([]);

  async function enviar(
    cuerpo: { accion: "preguntar" } | { accion: "aprobar"; quitar: string[] } | { accion: "responder"; contactoId: string; texto?: string },
  ) {
    setOcupado(cuerpo.accion === "responder" ? cuerpo.contactoId : cuerpo.accion);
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
  const pendiente = !sinAgente && (!agente || agente.estado === "corriendo");
  useEffect(() => {
    if (!pendiente) return;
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
  }, [pendiente, agente, posId]);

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
  const esperandoTestigo = !buscandoEmails && (candidato.referentes ?? []).some((ct) => ct.estado === "enviado" && ct.enlace);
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
    }, 10000);
    return () => {
      vivo = false;
      clearTimeout(t);
    };
  }, [esperandoTestigo, candidato.referentes, posId]);

  const contactos = candidato.referentes ?? [];
  const borradores = contactos.filter((ct) => ct.estado === "borrador");
  const actual = candidato.claims?.experiencias.find((x) => !x.fin)?.empresa;
  const bandeja = contactos.filter((ct) => ct.envio?.estado === "en_bandeja");

  return (
    <>
      <EstadoAgente agente={agente} sinAgente={sinAgente} />
      <CandidateProfile
        perfil={perfil}
        migas={migas}
        referencias={contactos.some((ct) => ct.estado === "respondido") ? "replied" : contactos.some((ct) => ct.estado !== "borrador") ? "asked" : "none"}
      />
      <section className="mx-auto w-full max-w-6xl px-6 pb-16" aria-labelledby="referees">
        <div className={`${tarjeta} flex flex-col gap-4 p-5`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex max-w-2xl flex-col gap-1">
              <h2 id="referees" className="text-lg font-semibold text-ink">
                Reference check
              </h2>
              <p className="text-sm text-muted">
                We invite the 2 closest ex-colleagues from each period to a short conversation with our assistant, which asks about the
                claims the data couldn&apos;t confirm. Nobody at {actual ? <strong>{actual}</strong> : "their current company"} is ever contacted,
                and the invitation never says which company or role is hiring.
              </p>
            </div>
            {!contactos.some((ct) => ct.estado !== "borrador") && (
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

          {candidato.referentes && !contactos.length && (
            <p className="text-sm text-muted">
              Nothing to ask: every open claim is either confirmed by data, at the current company, or at a stage with nobody who
              overlapped. They go to the interview questions.
            </p>
          )}

          {borradores.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-panel bg-review-tint p-3 text-sm text-review ring-1 ring-rule">
              <span>
                {borradores.length} {borradores.length === 1 ? "message is" : "messages are"} ready. Nothing is sent until you approve: review
                them, remove anyone you don&apos;t want to contact, then send.
              </span>
              <button
                type="button"
                className={btn1}
                disabled={!!ocupado || borradores.every((ct) => quitar.includes(ct.id))}
                onClick={async () => {
                  await enviar({ accion: "aprobar", quitar });
                  setQuitar([]);
                }}
              >
                {ocupado === "aprobar" && <Spinner />}
                Approve and send {borradores.length - borradores.filter((ct) => quitar.includes(ct.id)).length}
              </button>
            </div>
          )}

          {contactos.length > 0 && (
            <ul className="flex flex-col gap-3">
              {contactos.map((ct) => (
                <Mensaje
                  key={ct.id}
                  ct={ct}
                  ocupado={ocupado === ct.id}
                  bloqueado={!!ocupado}
                  quitado={quitar.includes(ct.id)}
                  onQuitar={() => setQuitar((q) => (q.includes(ct.id) ? q.filter((x) => x !== ct.id) : [...q, ct.id]))}
                  onResponder={(texto) => enviar({ accion: "responder", contactoId: ct.id, texto })}
                />
              ))}
            </ul>
          )}

          {bandeja.length > 0 && <Bandeja contactos={bandeja} />}
        </div>
      </section>
    </>
  );
}

function EstadoAgente({ agente, sinAgente }: { agente: CandidatoPos["agente"]; sinAgente: boolean }) {
  if (sinAgente && !agente) return null;
  const n = agente?.lineas.length ?? 0;
  const hechas = agente?.resultados?.filter((r) => r.status !== "unverified" && r.sources.length).length ?? 0;
  const texto =
    !agente || agente.estado === "corriendo"
      ? `Verification agent: checking ${n ? `${n} claims` : "the claims"} our data couldn't settle on the web and in Nova Recruiter…`
      : agente.estado === "error"
        ? `Verification agent: ${agente.error ?? "it failed"}. The profile shows what our data found.`
        : n === 0
          ? "Verification agent: nothing left to check, our data settled every claim."
          : `Verification agent: done. It found evidence for ${hechas} of ${n} claims.`;
  return (
    <div className="mx-auto mt-4 flex w-full max-w-6xl items-center gap-2 px-6 text-sm text-muted" role="status">
      {(!agente || agente.estado === "corriendo") && <Spinner />}
      {texto}
    </div>
  );
}

function Mensaje({
  ct,
  ocupado,
  bloqueado,
  quitado,
  onQuitar,
  onResponder,
}: {
  ct: ContactoRef;
  ocupado: boolean;
  bloqueado: boolean;
  quitado: boolean;
  onQuitar: () => void;
  onResponder: (texto?: string) => void;
}) {
  const [texto, setTexto] = useState("");
  return (
    <li className="flex flex-col gap-3 rounded-panel border border-rule p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm">
          <span className="font-semibold text-ink">To: {ct.referente.nombre}</span>
          <span className="text-muted">
            {" "}
            · {ct.referente.rol_actual} · overlapped at {ct.empresa} ({ct.referente.coincidencia})
          </span>
        </div>
        <div className="flex gap-2">
          <Etiqueta fuerte={ct.referente.via === "directa"}>{VIA[ct.referente.via]}</Etiqueta>
          <Chip tono={ct.estado === "respondido" ? "ok" : ct.estado === "borrador" ? (quitado ? "riesgo" : "revisar") : "pendiente"}>
            {ct.estado === "respondido" ? "Replied" : ct.estado === "borrador" ? (quitado ? "Draft · removed" : "Draft · not sent") : "Invited · awaiting reply"}
          </Chip>
        </div>
      </div>

      {ct.estado !== "borrador" && (ct.envio || ct.email || ct.enlace) && <Entrega ct={ct} />}

      <details className="text-sm text-ink">
        <summary className="cursor-pointer font-medium text-ink">{ct.asunto}</summary>
        <pre className="mt-2 whitespace-pre-wrap font-sans">{cuerpoConEnlace(ct)}</pre>
      </details>

      {ct.estado === "borrador" ? (
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
          <button type="button" className={btn2} disabled={bloqueado} onClick={onQuitar}>
            {quitado ? "Keep this message" : "Don't send this one"}
          </button>
          {quitado && <span>Will be discarded when you approve.</span>}
        </div>
      ) : ct.respuesta ? (
        <div className="flex flex-col gap-2">
          <p className={etiquetaSeccion}>
            Reply {ct.respuesta.origen === "simulada" ? "(simulated)" : ct.respuesta.origen === "testigo" ? "(from the referee, via their link)" : "(typed)"}
          </p>
          <blockquote className="whitespace-pre-wrap border-l-2 border-control-border pl-3 text-sm text-ink">{ct.respuesta.texto}</blockquote>
          <ul className="flex flex-col gap-1.5">
            {ct.preguntas.map((p) =>
              p.respuesta ? (
                <li key={p.checkId} className="flex flex-wrap items-baseline gap-2 text-sm">
                  <Chip tono={CLASIF[p.respuesta.clasificacion].tono}>{CLASIF[p.respuesta.clasificacion].texto}</Chip>
                  <span className="text-muted">{p.afirmacion}:</span>
                  <span className="italic text-ink">“{p.respuesta.cita}”</span>
                </li>
              ) : null,
            )}
          </ul>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <label className="sr-only" htmlFor={`r-${ct.id}`}>
            Reply from {ct.referente.nombre}
          </label>
          <textarea
            id={`r-${ct.id}`}
            className={`${campo} min-h-20`}
            placeholder={`Type ${ct.referente.nombre.split(" ")[0]}'s reply, or simulate it`}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
          />
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btn2} disabled={bloqueado} onClick={() => onResponder()}>
              {ocupado && !texto.trim() && <Spinner />}
              Simulate reply
            </button>
            <button type="button" className={btn2} disabled={bloqueado || !texto.trim()} onClick={() => onResponder(texto)}>
              {ocupado && texto.trim() && <Spinner />}
              Save typed reply
            </button>
          </div>
        </div>
      )}
    </li>
  );
}

/** How the approved message is being delivered, and the address it goes to with where it came from. */
function Entrega({ ct }: { ct: ContactoRef }) {
  const e = ct.envio && ENVIO[ct.envio.estado];
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
      {e && <Chip tono={e.tono}>{e.texto(ct.envio!.a)}</Chip>}
      {ct.enlace && ct.estado === "enviado" && (
        <a className="font-medium text-accent underline underline-offset-2" href={ct.enlace} target="_blank" rel="noreferrer">
          Referee&apos;s answer page
        </a>
      )}
      {ct.email ? (
        <span>
          {ct.email.direccion ? (
            <>
              Email: <span className="font-medium text-ink">{ct.email.direccion}</span>
            </>
          ) : (
            "No address found"
          )}{" "}
          (from {FUENTE_EMAIL[ct.email.fuente]}){ct.email.nota ? ` · ${ct.email.nota}` : ""}
        </span>
      ) : (
        ct.envio?.estado === "esperando_email" && <span>Looking up the referee&apos;s address…</span>
      )}
      {ct.envio?.error && <span className={ct.envio.estado === "fallido" ? "text-risk" : ""}>{ct.envio.error}</span>}
    </div>
  );
}

/** The outbox: approved messages that didn't really go out (no mail key, or an address not on the demo allowlist). */
function Bandeja({ contactos }: { contactos: ContactoRef[] }) {
  return (
    <details className="rounded-panel bg-paper p-3 text-sm ring-1 ring-rule">
      <summary className="cursor-pointer font-medium text-ink">
        Outbox · {contactos.length} {contactos.length === 1 ? "message" : "messages"} not sent
      </summary>
      <p className="mt-2 text-muted">
        In the demo, mail only goes to allowlisted addresses. These stay here: nobody was written to.
      </p>
      <ul className="mt-3 flex flex-col gap-3">
        {contactos.map((ct) => (
          <li key={ct.id} className="flex flex-col gap-1 rounded-control bg-surface p-3 ring-1 ring-rule">
            <div>
              <span className="font-semibold text-ink">To: {ct.referente.nombre}</span>
              <span className="text-muted"> &lt;{ct.envio?.a}&gt;</span>
            </div>
            <div className="text-muted">Subject: {ct.asunto}</div>
            <pre className="mt-1 whitespace-pre-wrap font-sans text-ink">{cuerpoConEnlace(ct)}</pre>
          </li>
        ))}
      </ul>
    </details>
  );
}

"use client";
// The candidate profile (teammate's screen) plus the reference check under it: "Ask referees" sends
// the messages, each one can get a simulated reply or one typed by someone in the room, and the
// profile above updates with what they said. See lib/referentes.ts.
import { useState } from "react";
import { CandidateProfile, type Miga } from "@/app/candidate-profile/CandidateProfile";
import type { Perfil } from "@/app/candidate-profile/data";
import { Aviso, btn1, btn2, campo, Chip, etiquetaSeccion, Spinner, tarjeta, type Tono } from "@/components/ui";
import { guardarCandidatos } from "@/lib/copy";
import type { CandidatoPos } from "@/lib/positions";
import type { Clasificacion, ContactoRef } from "@/lib/referentes";

const CLASIF: Record<Clasificacion, { texto: string; tono: Tono }> = {
  confirma: { texto: "Confirms", tono: "verde" },
  matiza: { texto: "Qualifies", tono: "ambar" },
  contradice: { texto: "Contradicts", tono: "rojo" },
  no_sabe: { texto: "Doesn't know", tono: "gris" },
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

  async function enviar(cuerpo: { accion: "preguntar" } | { accion: "responder"; contactoId: string; texto?: string }) {
    setOcupado(cuerpo.accion === "preguntar" ? "preguntar" : cuerpo.contactoId);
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

  const contactos = candidato.referentes ?? [];
  const actual = candidato.claims?.experiencias.find((x) => !x.fin)?.empresa;

  return (
    <>
      <CandidateProfile perfil={perfil} migas={migas} />
      <section className="mx-auto w-full max-w-6xl px-6 pb-16" aria-labelledby="referees">
        <div className={`${tarjeta} flex flex-col gap-4 p-5`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex max-w-2xl flex-col gap-1">
              <h2 id="referees" className="text-lg font-semibold text-zinc-900">
                Reference check
              </h2>
              <p className="text-sm text-zinc-600">
                Up to 3 claims the data couldn&apos;t confirm, asked to the 2 closest ex-colleagues from that period, at most 2
                open questions each. Nobody at {actual ? <strong>{actual}</strong> : "their current company"} is ever contacted.
                The message says who asks, not for which role.
              </p>
            </div>
            <button type="button" className={btn1} disabled={!!ocupado} onClick={() => enviar({ accion: "preguntar" })}>
              {ocupado === "preguntar" && <Spinner />}
              {contactos.length ? "Ask again" : "Ask referees"}
            </button>
          </div>

          {error && <Aviso>{error}</Aviso>}

          {candidato.referentes && !contactos.length && (
            <p className="text-sm text-zinc-600">
              Nothing to ask: every open claim is either confirmed by data, at the current company, or at a stage with nobody who
              overlapped. They go to the interview questions.
            </p>
          )}

          {contactos.length > 0 && (
            <ul className="flex flex-col gap-3">
              {contactos.map((ct) => (
                <Mensaje key={ct.id} ct={ct} ocupado={ocupado === ct.id} bloqueado={!!ocupado} onResponder={(texto) => enviar({ accion: "responder", contactoId: ct.id, texto })} />
              ))}
            </ul>
          )}
        </div>
      </section>
    </>
  );
}

function Mensaje({
  ct,
  ocupado,
  bloqueado,
  onResponder,
}: {
  ct: ContactoRef;
  ocupado: boolean;
  bloqueado: boolean;
  onResponder: (texto?: string) => void;
}) {
  const [texto, setTexto] = useState("");
  return (
    <li className="flex flex-col gap-3 rounded-lg border border-stone-200 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm">
          <span className="font-semibold text-zinc-900">To: {ct.referente.nombre}</span>
          <span className="text-zinc-600">
            {" "}
            · {ct.referente.rol_actual} · overlapped at {ct.empresa} ({ct.referente.coincidencia})
          </span>
        </div>
        <div className="flex gap-2">
          <Chip tono="azul" punto={false}>
            {VIA[ct.referente.via]}
          </Chip>
          <Chip tono={ct.estado === "respondido" ? "verde" : "gris"}>{ct.estado === "respondido" ? "Replied" : "Sent · awaiting reply"}</Chip>
        </div>
      </div>

      <details className="text-sm text-zinc-700">
        <summary className="cursor-pointer font-medium text-zinc-900">{ct.asunto}</summary>
        <pre className="mt-2 whitespace-pre-wrap font-sans">{ct.cuerpo}</pre>
      </details>

      {ct.respuesta ? (
        <div className="flex flex-col gap-2">
          <p className={etiquetaSeccion}>Reply {ct.respuesta.origen === "simulada" ? "(simulated)" : "(typed)"}</p>
          <blockquote className="whitespace-pre-wrap border-l-2 border-stone-300 pl-3 text-sm text-zinc-800">{ct.respuesta.texto}</blockquote>
          <ul className="flex flex-col gap-1.5">
            {ct.preguntas.map((p) =>
              p.respuesta ? (
                <li key={p.checkId} className="flex flex-wrap items-baseline gap-2 text-sm">
                  <Chip tono={CLASIF[p.respuesta.clasificacion].tono}>{CLASIF[p.respuesta.clasificacion].texto}</Chip>
                  <span className="text-zinc-600">{p.afirmacion}:</span>
                  <span className="italic text-zinc-900">“{p.respuesta.cita}”</span>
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

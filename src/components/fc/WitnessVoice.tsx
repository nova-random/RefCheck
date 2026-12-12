"use client";
// The witness conversation by voice: an ElevenLabs agent asks about one line of a former colleague's CV.
// The transcript appears as they talk, and the line on paper takes the reviewer's pen mark when the agent
// records the answer (client tool `registrar_respuesta`, declared in scripts/elevenlabs-agente.ts).
// On a real link (lib/testigo.ts) the agent asks the questions the recruiter approved, and when the call ends
// the transcript goes to POST /api/witness/reply, where it is read like any reply. The demo saves nothing.
// Hanging up: the agent calls its end_call tool after the goodbye (scripts/elevenlabs-agente.ts); if it doesn't,
// the page hangs up itself once the goodbye has been said and the witness adds nothing.
import { ConversationProvider, useConversation } from "@elevenlabs/react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Conversacion } from "@/lib/candidate-area";
import { boton, boton2, entrada } from "./brand";

interface Mensaje {
  de: "agente" | "testigo";
  texto: string;
}
/** A goodbye from the agent: once it has finished saying it, the call can end. */
const DESPEDIDA = /\b(adi[oó]s|hasta luego|hasta pronto|que vaya bien|que te vaya bien|good ?bye|bye|take care)\b/i;
/** How long after the goodbye the page waits for the witness before hanging up. */
const ESPERA_COLGAR = 4000;

export function WitnessVoice({ conversacion, token }: { conversacion: Conversacion; token: string }) {
  return (
    <ConversationProvider>
      <Llamada c={conversacion} token={token} />
    </ConversationProvider>
  );
}

function Llamada({ c, token }: { c: Conversacion; token: string }) {
  const [mensajes, setMensajes] = useState<Mensaje[]>([]);
  const [fase, setFase] = useState<"antes" | "abriendo" | "hablando" | "fin">("antes");
  const [error, setError] = useState<string | null>(null);
  const [texto, setTexto] = useState("");
  const [soloTexto, setSoloTexto] = useState(false);
  const fin = useRef<HTMLDivElement>(null);
  const nombre = c.candidato.split(" ")[0];
  const n = c.preguntas?.length ?? 3;
  // Real link: the transcript, kept in a ref too so the end of the call can send it; sent only once.
  const [envio, setEnvio] = useState<"enviando" | "enviado" | { error: string } | null>(c.respondida ? "enviado" : null);
  const transcripcion = useRef<Mensaje[]>([]);
  const enviada = useRef(!!c.respondida);
  // The agent said goodbye and the witness hasn't spoken since: hang up when it stops talking.
  const [despedida, setDespedida] = useState(false);

  const conv = useConversation({
    onMessage: (m) => {
      const de: Mensaje["de"] = (m.role ?? (m.source === "ai" ? "agent" : "user")) === "agent" ? "agente" : "testigo";
      if (m.message?.trim()) {
        transcripcion.current = [...transcripcion.current, { de, texto: m.message }];
        setMensajes((x) => [...x, { de, texto: m.message }]);
        setDespedida(de === "agente" && DESPEDIDA.test(m.message));
      }
    },
    onConnect: () => setFase("hablando"),
    onDisconnect: () => {
      setDespedida(false);
      setFase((f) => (f === "antes" ? f : "fin"));
      void mandar();
    },
    onError: (e) => setError(typeof e === "string" ? e : "The call dropped. You can start it again."),
    clientTools: {
      // The verdict stays with the agent and the recruiter: what the CV says is never shown to the witness.
      registrar_respuesta: () => "recorded",
    },
  });

  useEffect(() => {
    const caja = fin.current?.parentElement;
    if (caja) caja.scrollTop = caja.scrollHeight;
  }, [mensajes]);

  // Backstop for end_call: after the goodbye, once the agent's voice has stopped (in writing it never speaks),
  // a short wait for the witness, then hang up. Anything the witness says cancels it.
  const sesion = useRef(conv);
  useEffect(() => {
    sesion.current = conv;
  });
  const abierta = fase === "hablando";
  useEffect(() => {
    if (!despedida || !abierta || conv.isSpeaking) return;
    const t = setTimeout(() => sesion.current.endSession(), ESPERA_COLGAR);
    return () => clearTimeout(t);
  }, [despedida, abierta, conv.isSpeaking]);

  // Leaving the page hangs up too: no voice or open session left behind.
  useEffect(
    () => () => {
      try {
        sesion.current.endSession();
      } catch {
        // nothing was open
      }
    },
    [],
  );

  /** Real link: the call's transcript goes to the hiring team, once, when it ends with something said by the referee. */
  async function mandar() {
    const dichos = transcripcion.current;
    if (!c.preguntas?.length || enviada.current || !dichos.some((m) => m.de === "testigo")) return;
    enviada.current = true;
    setEnvio("enviando");
    try {
      const res = await fetch("/api/witness/reply", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token, texto: dichos.map((m) => `${m.de === "agente" ? "Assistant" : c.testigo}: ${m.texto}`).join("\n") }),
      });
      const d = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(d.error ?? "Your answers could not be sent.");
      setEnvio("enviado");
    } catch (e) {
      enviada.current = false;
      setEnvio({ error: (e as Error).message });
    }
  }

  async function empezar(escrito: boolean) {
    setError(null);
    setFase("abriendo");
    setSoloTexto(escrito);
    try {
      if (!escrito) await navigator.mediaDevices.getUserMedia({ audio: true });
      const r = await fetch("/api/witness/session", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token }) });
      const d = (await r.json()) as { signedUrl?: string; variables?: Record<string, string>; error?: string };
      if (!r.ok || !d.signedUrl) throw new Error(d.error ?? "The conversation could not be opened.");
      conv.startSession({ signedUrl: d.signedUrl, dynamicVariables: d.variables, textOnly: escrito });
    } catch (e) {
      const sinMicro = e instanceof DOMException;
      setError(sinMicro ? "The browser did not allow the microphone. Allow it and try again, or answer in writing." : (e as Error).message);
      setFase("antes");
    }
  }
  function alEnviar(e: FormEvent) {
    e.preventDefault();
    if (!texto.trim()) return;
    conv.sendUserMessage(texto.trim());
    setDespedida(false);
    transcripcion.current = [...transcripcion.current, { de: "testigo", texto: texto.trim() }];
    setMensajes((x) => [...x, { de: "testigo", texto: texto.trim() }]);
    setTexto("");
  }

  const hablando = fase === "hablando";
  return (
    <main className="mx-auto grid w-full max-w-5xl flex-1 gap-8 px-5 py-8 lg:grid-cols-[minmax(0,1fr)_340px]">
      <section className="flex h-[min(680px,calc(100vh-130px))] min-h-[480px] flex-col rounded-panel border border-rule bg-surface" aria-label="Conversation">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-rule px-6 py-4">
          <div className="min-w-0 flex-1">
            <h1 className="text-[22px] font-semibold leading-tight tracking-[-0.02em]">
              A question about {c.candidato}
            </h1>
            <p className="mt-1 text-[14px] text-muted">A two-minute call with our assistant. You can hang up at any point.</p>
          </div>
          {hablando && (
            <p className="flex items-center gap-2 text-[14px] font-semibold" aria-live="polite">
              <span aria-hidden className={`h-[9px] w-[9px] rounded-[1px] ${conv.isSpeaking ? "bg-ink" : "bg-ok"}`} />
              {soloTexto ? "Connected" : conv.isSpeaking ? "The assistant is speaking" : "Listening to you"}
            </p>
          )}
        </div>

        {fase === "antes" || fase === "abriendo" ? (
          <div className="flex flex-1 flex-col items-start justify-center gap-4 px-6 py-8 sm:px-10">
            <p className="max-w-[52ch] text-[17px] leading-relaxed">
              {c.respondida
                ? "You already sent your answers. Thank you for taking the time!"
                : `${c.consentimiento ? `${nombre} is applying for a job and has agreed that we ask you about it. ` : `It is about your time at ${c.empresa} with ${nombre}. `}The assistant will ask ${n === 1 ? "one short question" : `${n} short questions`} out loud, and you answer by talking.`}
            </p>
            <p className="max-w-[52ch] text-[14.5px] text-muted">Your browser will ask for the microphone. Nothing is recorded before you start.</p>
            <div className={`flex flex-wrap gap-2 ${c.respondida ? "hidden" : ""}`}>
              <button className={boton} disabled={fase === "abriendo"} onClick={() => void empezar(false)}>
                {fase === "abriendo" ? "Connecting…" : "Start the call"}
              </button>
              <button className={boton2} disabled={fase === "abriendo"} onClick={() => void empezar(true)}>
                Answer in writing instead
              </button>
            </div>
            {error && (
              <p role="alert" className="text-[14.5px] font-medium text-risk">
                {error}
              </p>
            )}
          </div>
        ) : (
          <>
            <div className="flex flex-1 flex-col gap-3 overflow-y-auto px-6 py-5" aria-live="polite">
              {mensajes.length === 0 && <p className="text-[14.5px] text-muted">Connecting you with the assistant…</p>}
              {mensajes.map((m, i) => (
                <p
                  key={i}
                  className={`max-w-[85%] whitespace-pre-wrap rounded-panel px-4 py-2.5 text-[15px] leading-relaxed ${
                    m.de === "agente" ? "self-start rounded-bl-md bg-none-tint" : "self-end rounded-br-md bg-accent text-white"
                  }`}
                >
                  {m.texto}
                </p>
              ))}
              {fase === "fin" && <p className="self-start text-[14.5px] font-semibold">The call has ended. Thank you for taking the time.</p>}
              {envio === "enviando" && <p className="self-start text-[14.5px] text-muted">Sending your answers to the hiring team…</p>}
              {envio === "enviado" && fase === "fin" && <p className="self-start text-[14.5px] text-muted">Your answers were sent to the hiring team.</p>}
              {envio && typeof envio === "object" && (
                <p role="alert" className="self-start text-[14.5px] font-medium text-risk">
                  {envio.error}{" "}
                  <button className="underline" onClick={() => void mandar()}>
                    Try again
                  </button>
                </p>
              )}
              {error && (
                <p role="alert" className="self-start text-[14.5px] font-medium text-risk">
                  {error}
                </p>
              )}
              <div ref={fin} />
            </div>
            <div className="flex flex-wrap items-center gap-2 border-t border-rule px-6 py-4">
              {hablando ? (
                <>
                  <form onSubmit={alEnviar} className="flex min-w-0 flex-1 basis-64 gap-2">
                    <input
                      id="witness-voice-text"
                      value={texto}
                      onChange={(e) => {
                        setTexto(e.target.value);
                        conv.sendUserActivity();
                      }}
                      placeholder={soloTexto ? "Write your answer" : "Or write your answer"}
                      autoComplete="off"
                      className={entrada}
                    />
                    <button type="submit" disabled={!texto.trim()} className={boton2}>
                      Send
                    </button>
                  </form>
                  {!soloTexto && (
                    <button className={boton2} aria-pressed={conv.isMuted} onClick={() => conv.setMuted(!conv.isMuted)}>
                      {conv.isMuted ? "Unmute" : "Mute"}
                    </button>
                  )}
                  <button className={boton} onClick={() => conv.endSession()}>
                    Hang up
                  </button>
                </>
              ) : envio === "enviado" || envio === "enviando" ? null : (
                <button className={boton2} onClick={() => void empezar(soloTexto)}>
                  Start again
                </button>
              )}
            </div>
          </>
        )}
      </section>

      <aside className="flex flex-col gap-5">
        <div className="rounded-panel border border-rule bg-surface px-6 pb-6 pt-5">
          <p className="text-[19px] font-semibold leading-tight">{c.candidato}</p>
          <p className="mt-3 border-b border-ink pb-1 text-[13px] font-semibold text-muted">What you are asked about</p>
          <div className="relative mt-3 pl-8">
            <p className="text-[15.5px] font-semibold leading-snug">
              {/* The job title and dates of the CV are not shown: the witness gives their own version first. */}
              Their time at {c.empresa}
            </p>
            <p className="mt-1 text-[13.5px] text-muted">
              What they did there and when, as you remember it
            </p>
          </div>
        </div>
        <div className="text-[13.5px] leading-relaxed text-muted">
          <p className="font-semibold text-ink">Why you</p>
          <p className="mt-1">You were {c.coincidencia.replace(" as you", ` as ${nombre}`)}.</p>
          <p className="mt-3 font-semibold text-ink">What happens with your answers</p>
          <p className="mt-1">
            They go to the hiring team that asked, attached to this part of the CV.
            {c.consentimiento && ` ${nombre} agreed to you being asked.`}
          </p>
        </div>
      </aside>
    </main>
  );
}

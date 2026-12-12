"use client";
// The witness conversation: a call with an ElevenLabs agent about a former colleague's time at a company.
// It looks like a call: someone to answer, a voice that moves while it speaks, a timer and round controls;
// what is said appears as captions, and writing instead of talking is always one tap away.
// The transcript appears as they talk, and the line on paper takes the reviewer's pen mark when the agent
// records the answer (client tool `registrar_respuesta`, declared in scripts/elevenlabs-agente.ts).
// On a real link (lib/testigo.ts) the agent asks the questions the recruiter approved, and when the call ends
// the transcript goes to POST /api/witness/reply, where it is read like any reply. The demo saves nothing.
// Hanging up: the agent calls its end_call tool after the goodbye (scripts/elevenlabs-agente.ts); if it doesn't,
// the page hangs up itself once the goodbye has been said and the witness adds nothing.
import { ConversationProvider, useConversation } from "@elevenlabs/react";
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import type { Conversacion } from "@/lib/candidate-area";
import { IDIOMAS, idiomaDe, type Idioma } from "@/lib/idiomas";
import { Sello } from "@/components/Sidebar";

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
  const [verTexto, setVerTexto] = useState(false);
  // The language of the call: the one picked here, else the referee's own when we know it, else their browser's.
  const delNavegador = useSyncExternalStore(
    () => () => {},
    () => navigator.language,
    () => "es",
  );
  const [elegido, setIdioma] = useState<Idioma | null>(null);
  const idioma: Idioma = elegido ?? idiomaDe(c.idioma) ?? idiomaDe(delNavegador) ?? "en";
  const [segundos, setSegundos] = useState(0);
  const fin = useRef<HTMLDivElement>(null);
  const nombre = c.candidato.split(" ")[0];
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
      const r = await fetch("/api/witness/session", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token, idioma }) });
      const d = (await r.json()) as { signedUrl?: string; variables?: Record<string, string>; error?: string };
      if (!r.ok || !d.signedUrl) throw new Error(d.error ?? "The conversation could not be opened.");
      conv.startSession({ signedUrl: d.signedUrl, dynamicVariables: d.variables, textOnly: escrito, overrides: { agent: { language: idioma } } });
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
  useEffect(() => {
    if (!hablando) return;
    const t = setInterval(() => setSegundos((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [hablando]);
  const reloj = `${String(Math.floor(segundos / 60)).padStart(2, "0")}:${String(segundos % 60).padStart(2, "0")}`;
  const ultimaDelAgente = [...mensajes].reverse().find((m) => m.de === "agente")?.texto;
  const escribir = soloTexto || verTexto;
  const habla = hablando && !soloTexto && conv.isSpeaking;
  const escucha = hablando && !soloTexto && !conv.isSpeaking;

  return (
    <main className="relative flex w-full flex-1 flex-col items-center overflow-hidden bg-ink px-5 py-8 text-white">
      <style>{`
        @keyframes fc-onda{0%{transform:scale(1);opacity:.55}100%{transform:scale(1.9);opacity:0}}
        @keyframes fc-late{0%,100%{transform:scale(1)}50%{transform:scale(1.06)}}
        @keyframes fc-barra{0%,100%{transform:scaleY(.25)}50%{transform:scaleY(1)}}
        .fc-onda{animation:fc-onda 2.2s ease-out infinite}
        .fc-late{animation:fc-late 1.1s ease-in-out infinite}
        .fc-barra{animation:fc-barra .9s ease-in-out infinite;transform-origin:center}
      `}</style>
      {/* A soft light behind the caller. */}
      <div aria-hidden className="pointer-events-none absolute left-1/2 top-[-20%] h-[70vh] w-[70vh] -translate-x-1/2 rounded-full opacity-40 blur-3xl" style={{ background: "radial-gradient(circle, var(--color-accent) 0%, transparent 65%)" }} />

      <div className="relative flex w-full max-w-[560px] flex-1 flex-col items-center">
        <p className="text-[13px] font-medium text-white/60" aria-live="polite">
          {fase === "antes" ? "Incoming call" : fase === "abriendo" ? "Connecting…" : fase === "fin" ? "Call ended" : soloTexto ? "Chat · connected" : reloj}
        </p>

        {/* The caller: rings move while it rings and while the assistant speaks. */}
        <div className="relative mt-8 flex h-40 w-40 items-center justify-center">
          {(fase === "antes" || fase === "abriendo" || habla) && (
            <>
              <span aria-hidden className="fc-onda absolute inset-0 rounded-full bg-white/20" />
              <span aria-hidden className="fc-onda absolute inset-0 rounded-full bg-white/20" style={{ animationDelay: "1.1s" }} />
            </>
          )}
          <span className={`relative flex h-32 w-32 items-center justify-center rounded-full bg-white shadow-[0_20px_60px_-10px_rgb(0_0_0/0.6)] ${habla ? "fc-late" : ""}`}>
            {fase === "fin" ? (
              <svg aria-hidden width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="var(--color-ok)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 12.5l4.5 4.5L19 7.5" />
              </svg>
            ) : (
              <Sello lado={64} />
            )}
          </span>
        </div>

        <h1 className="mt-7 text-center text-[26px] font-bold leading-tight tracking-[-0.02em]">
          {fase === "fin" ? `Thank you, ${c.testigo.split(" ")[0]}` : "Fast check assistant"}
        </h1>
        <p className="mt-1.5 text-center text-[15px] text-white/70">
          {fase === "fin"
            ? envio === "enviando"
              ? "Sending your answers to the hiring team…"
              : envio === "enviado"
                ? "Your answers were sent to the hiring team."
                : "That was all. You can close this page."
            : `About your time at ${c.empresa} with ${nombre}`}
        </p>

        {/* Before the call */}
        {(fase === "antes" || fase === "abriendo") && (
          <div className="mt-8 flex w-full flex-col items-center gap-6">
            <p className="max-w-[44ch] text-center text-[16px] leading-relaxed text-white/85">
              {c.respondida
                ? "You already sent your answers. Thank you for taking the time!"
                : `Hi ${c.testigo.split(" ")[0]}. ${c.consentimiento ? `${nombre} agreed that we ask you. ` : ""}A few short questions about what you remember, two or three minutes. You can hang up whenever you like.`}
            </p>
            {!c.respondida && (
              <>
                <div className="flex items-start justify-center gap-10">
                  <button type="button" disabled={fase === "abriendo"} onClick={() => void empezar(false)} className="group flex flex-col items-center gap-2.5 disabled:opacity-60">
                    <span className="flex h-[76px] w-[76px] items-center justify-center rounded-full bg-[#21A35B] shadow-[0_12px_30px_-8px_rgb(33_163_91/0.8)] transition-transform group-hover:scale-105 group-active:scale-95">
                      <svg aria-hidden width="30" height="30" viewBox="0 0 24 24" fill="#fff">
                        <path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.58 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.46.58 3.6a1 1 0 0 1-.25 1z" />
                      </svg>
                    </span>
                    <span className="text-[14px] font-semibold">{fase === "abriendo" ? "Connecting…" : "Answer the call"}</span>
                  </button>
                  <button type="button" disabled={fase === "abriendo"} onClick={() => void empezar(true)} className="group flex flex-col items-center gap-2.5 disabled:opacity-60">
                    <span className="flex h-[76px] w-[76px] items-center justify-center rounded-full bg-white/12 ring-1 ring-white/25 transition-transform group-hover:scale-105 group-active:scale-95">
                      <svg aria-hidden width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M4 5.5h16v10.5H9.5L5.5 19.5V16H4z" />
                        <path d="M8 9.5h8M8 12.5h5" />
                      </svg>
                    </span>
                    <span className="text-[14px] font-semibold">Write instead</span>
                  </button>
                </div>
                <label className="flex items-center gap-2.5 text-[14px] text-white/75">
                  Language of the call
                  <select
                    value={idioma}
                    onChange={(e) => setIdioma(e.target.value as Idioma)}
                    disabled={fase === "abriendo"}
                    className="min-h-10 rounded-full bg-white/12 px-3.5 text-[14px] font-semibold text-white ring-1 ring-white/25"
                  >
                    {IDIOMAS.map((i) => (
                      <option key={i.id} value={i.id} className="text-ink">
                        {i.nombre}
                      </option>
                    ))}
                  </select>
                </label>
                <p className="text-center text-[13px] text-white/55">Your browser will ask for the microphone. Nothing is recorded before you answer.</p>
              </>
            )}
            {error && (
              <p role="alert" className="rounded-control bg-white/10 px-4 py-2.5 text-center text-[14px] font-medium text-[#FFB4A8]">
                {error}
              </p>
            )}
          </div>
        )}

        {/* During a voice call: who is talking, and the assistant's last words as a caption. */}
        {hablando && !soloTexto && (
          <div className="mt-6 flex w-full flex-col items-center gap-4" aria-live="polite">
            <p className="flex items-center gap-2.5 text-[14px] font-semibold text-white/85">
              <span aria-hidden className="flex h-5 items-center gap-[3px]">
                {[0, 1, 2, 3, 4].map((k) => (
                  <span key={k} className={`w-[3px] rounded-full ${escucha ? "fc-barra bg-[#4ADE80]" : "bg-white/40"}`} style={{ height: 18, animationDelay: `${k * 0.12}s`, transform: escucha ? undefined : "scaleY(.25)" }} />
                ))}
              </span>
              {conv.isMuted ? "You are muted" : habla ? "The assistant is speaking" : "Listening to you"}
            </p>
            {!verTexto && ultimaDelAgente && (
              <p className="max-w-[46ch] text-center text-[19px] font-medium leading-snug" style={{ textWrap: "balance" }}>
                {ultimaDelAgente}
              </p>
            )}
            {!verTexto && !ultimaDelAgente && <p className="text-[15px] text-white/60">Connecting you with the assistant…</p>}
          </div>
        )}

        {/* The conversation in writing: always in chat mode, on request during a call, and after it ends. */}
        {(hablando || fase === "fin") && (escribir || fase === "fin") && (
          <div className="mt-6 flex min-h-0 w-full flex-1 flex-col overflow-hidden rounded-panel bg-white/8 ring-1 ring-white/15">
            <div className="flex max-h-[38vh] min-h-[120px] flex-1 flex-col gap-2.5 overflow-y-auto px-4 py-4" aria-live="polite">
              {mensajes.length === 0 && <p className="text-[14.5px] text-white/60">Connecting you with the assistant…</p>}
              {mensajes.map((m, i) => (
                <p
                  key={i}
                  className={`max-w-[85%] whitespace-pre-wrap rounded-panel px-4 py-2.5 text-[15px] leading-relaxed ${
                    m.de === "agente" ? "self-start rounded-bl-md bg-white/12" : "self-end rounded-br-md bg-white text-ink"
                  }`}
                >
                  {m.texto}
                </p>
              ))}
              {envio && typeof envio === "object" && (
                <p role="alert" className="self-start text-[14.5px] font-medium text-[#FFB4A8]">
                  {envio.error}{" "}
                  <button className="underline" onClick={() => void mandar()}>
                    Try again
                  </button>
                </p>
              )}
              {error && (
                <p role="alert" className="self-start text-[14.5px] font-medium text-[#FFB4A8]">
                  {error}
                </p>
              )}
              <div ref={fin} />
            </div>
            {hablando && (
              <form onSubmit={alEnviar} className="flex gap-2 border-t border-white/15 p-3">
                <input
                  id="witness-voice-text"
                  value={texto}
                  onChange={(e) => {
                    setTexto(e.target.value);
                    conv.sendUserActivity();
                  }}
                  placeholder="Write your answer"
                  autoComplete="off"
                  className="min-h-11 min-w-0 flex-1 rounded-full bg-white px-4 text-[15px] text-ink placeholder:text-muted"
                />
                <button type="submit" disabled={!texto.trim()} className="min-h-11 rounded-full bg-white px-5 text-[14px] font-semibold text-ink disabled:opacity-50">
                  Send
                </button>
              </form>
            )}
          </div>
        )}

        {/* Call controls */}
        {hablando && (
          <div className="mt-auto flex items-start justify-center gap-8 pt-8">
            {!soloTexto && (
              <Control texto={conv.isMuted ? "Unmute" : "Mute"} activo={conv.isMuted} onClick={() => conv.setMuted(!conv.isMuted)}>
                <path d="M12 4a2.5 2.5 0 0 0-2.5 2.5v5a2.5 2.5 0 0 0 5 0v-5A2.5 2.5 0 0 0 12 4zM6.5 11.5a5.5 5.5 0 0 0 11 0M12 17v3" />
                {conv.isMuted && <path d="M5 5l14 14" />}
              </Control>
            )}
            {!soloTexto && (
              <Control texto={verTexto ? "Hide text" : "Write"} activo={verTexto} onClick={() => setVerTexto((v) => !v)}>
                <path d="M4 5.5h16v10.5H9.5L5.5 19.5V16H4z" />
                <path d="M8 9.5h8M8 12.5h5" />
              </Control>
            )}
            <button type="button" onClick={() => conv.endSession()} className="group flex flex-col items-center gap-2">
              <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#E5484D] shadow-[0_12px_30px_-8px_rgb(229_72_77/0.8)] transition-transform group-hover:scale-105 group-active:scale-95">
                <svg aria-hidden width="28" height="28" viewBox="0 0 24 24" fill="#fff" style={{ transform: "rotate(135deg)" }}>
                  <path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.58 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.46.58 3.6a1 1 0 0 1-.25 1z" />
                </svg>
              </span>
              <span className="text-[13px] font-semibold">{soloTexto ? "End" : "Hang up"}</span>
            </button>
          </div>
        )}

        {fase === "fin" && envio !== "enviado" && envio !== "enviando" && (
          <button type="button" onClick={() => void empezar(soloTexto)} className="mt-6 min-h-11 rounded-full bg-white/12 px-5 text-[14px] font-semibold ring-1 ring-white/25 hover:bg-white/20">
            Start again
          </button>
        )}

        <p className="mt-auto max-w-[52ch] pt-8 text-center text-[12.5px] leading-relaxed text-white/50">
          You were {c.coincidencia.replace(" as you", ` as ${nombre}`)}. Your answers go only to the hiring team that asked.
        </p>
      </div>
    </main>
  );
}

function Control({ texto, activo, onClick, children }: { texto: string; activo?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={activo} onClick={onClick} className="group flex flex-col items-center gap-2">
      <span className={`flex h-16 w-16 items-center justify-center rounded-full ring-1 ring-white/25 transition-transform group-hover:scale-105 group-active:scale-95 ${activo ? "bg-white text-ink" : "bg-white/12 text-white"}`}>
        <svg aria-hidden width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          {children}
        </svg>
      </span>
      <span className="text-[13px] font-semibold">{texto}</span>
    </button>
  );
}

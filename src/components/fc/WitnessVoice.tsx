"use client";
// The witness conversation by voice: an ElevenLabs agent asks about one line of a former colleague's CV.
// The transcript appears as they talk, and the line on paper takes the reviewer's pen mark when the agent
// records the answer (client tool `registrar_respuesta`, declared in scripts/elevenlabs-agente.ts).
import { ConversationProvider, useConversation } from "@elevenlabs/react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Conversacion } from "@/lib/candidate-area";
import { ESTADO, F_PAPEL, F_TITULAR, Marca, Nota, boton, boton2, entrada, type Estado } from "./brand";

interface Mensaje {
  de: "agente" | "testigo";
  texto: string;
}
/** What the agent records, in the app's own terms (lib/referentes.ts). */
const A_ESTADO: Record<string, Estado> = { confirma: "verificada", matiza: "matizada", contradice: "desmentida", no_sabe: "pendiente" };

export function WitnessVoice({ conversacion, token }: { conversacion: Conversacion; token: string }) {
  return (
    <ConversationProvider>
      <Llamada c={conversacion} token={token} />
    </ConversationProvider>
  );
}

function Llamada({ c, token }: { c: Conversacion; token: string }) {
  const [mensajes, setMensajes] = useState<Mensaje[]>([]);
  const [marca, setMarca] = useState<{ estado: Estado; nota: string } | null>(null);
  const [fase, setFase] = useState<"antes" | "abriendo" | "hablando" | "fin">("antes");
  const [error, setError] = useState<string | null>(null);
  const [texto, setTexto] = useState("");
  const [soloTexto, setSoloTexto] = useState(false);
  const fin = useRef<HTMLDivElement>(null);
  const nombre = c.candidato.split(" ")[0];

  const conv = useConversation({
    onMessage: (m) => {
      const de = (m.role ?? (m.source === "ai" ? "agent" : "user")) === "agent" ? "agente" : "testigo";
      if (m.message?.trim()) setMensajes((x) => [...x, { de, texto: m.message }]);
    },
    onConnect: () => setFase("hablando"),
    onDisconnect: () => setFase((f) => (f === "antes" ? f : "fin")),
    onError: (e) => setError(typeof e === "string" ? e : "The call dropped. You can start it again."),
    clientTools: {
      registrar_respuesta: (p: Record<string, unknown>) => {
        const estado = A_ESTADO[String(p.resultado)] ?? "pendiente";
        setMarca({ estado, nota: String(p.nota ?? "").slice(0, 160) || ESTADO[estado].texto });
        return "recorded";
      },
    },
  });

  useEffect(() => {
    const caja = fin.current?.parentElement;
    if (caja) caja.scrollTop = caja.scrollHeight;
  }, [mensajes]);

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
    setMensajes((x) => [...x, { de: "testigo", texto: texto.trim() }]);
    setTexto("");
  }

  const hablando = fase === "hablando";
  return (
    <main className="mx-auto grid w-full max-w-5xl flex-1 gap-8 px-5 py-8 lg:grid-cols-[minmax(0,1fr)_340px]">
      <section className="flex h-[min(680px,calc(100vh-130px))] min-h-[480px] flex-col rounded-xl border border-[#E3E4E8] bg-white" aria-label="Conversation">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-[#E3E4E8] px-6 py-4">
          <div className="min-w-0 flex-1">
            <h1 className="text-[22px] font-semibold leading-tight tracking-tight" style={F_TITULAR}>
              A question about {c.candidato}
            </h1>
            <p className="mt-1 text-[14px] text-[#555B69]">A two-minute call with our assistant. You can hang up at any point.</p>
          </div>
          {hablando && (
            <p className="flex items-center gap-2 text-[14px] font-semibold" aria-live="polite">
              <span className={`h-2.5 w-2.5 rounded-full ${conv.isSpeaking ? "animate-pulse bg-[#2743D6]" : "bg-[#1B8A4B]"}`} />
              {soloTexto ? "Connected" : conv.isSpeaking ? "The assistant is speaking" : "Listening to you"}
            </p>
          )}
        </div>

        {fase === "antes" || fase === "abriendo" ? (
          <div className="flex flex-1 flex-col items-start justify-center gap-4 px-6 py-8 sm:px-10">
            <p className="max-w-[52ch] text-[17px] leading-relaxed">
              {nombre} is applying for a job and has agreed that we ask you about one line of the CV. The assistant will ask three short questions out loud, and you answer by
              talking.
            </p>
            <p className="max-w-[52ch] text-[14.5px] text-[#555B69]">Your browser will ask for the microphone. Nothing is recorded before you start.</p>
            <div className="flex flex-wrap gap-2">
              <button className={boton} disabled={fase === "abriendo"} onClick={() => void empezar(false)}>
                {fase === "abriendo" ? "Connecting…" : "Start the call"}
              </button>
              <button className={boton2} disabled={fase === "abriendo"} onClick={() => void empezar(true)}>
                Answer in writing instead
              </button>
            </div>
            {error && (
              <p role="alert" className="text-[14.5px] font-medium text-[#D22F27]">
                {error}
              </p>
            )}
          </div>
        ) : (
          <>
            <div className="flex flex-1 flex-col gap-3 overflow-y-auto px-6 py-5" aria-live="polite">
              {mensajes.length === 0 && <p className="text-[14.5px] text-[#555B69]">Connecting you with the assistant…</p>}
              {mensajes.map((m, i) => (
                <p
                  key={i}
                  className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-[15px] leading-relaxed ${
                    m.de === "agente" ? "self-start rounded-bl-md bg-[#F1F2F5]" : "self-end rounded-br-md bg-[#2743D6] text-white"
                  }`}
                >
                  {m.texto}
                </p>
              ))}
              {fase === "fin" && <p className="self-start text-[14.5px] font-semibold">The call has ended. Thank you for taking the time.</p>}
              {error && (
                <p role="alert" className="self-start text-[14.5px] font-medium text-[#D22F27]">
                  {error}
                </p>
              )}
              <div ref={fin} />
            </div>
            <div className="flex flex-wrap items-center gap-2 border-t border-[#E3E4E8] px-6 py-4">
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
              ) : (
                <button className={boton2} onClick={() => void empezar(soloTexto)}>
                  Start again
                </button>
              )}
            </div>
          </>
        )}
      </section>

      <aside className="flex flex-col gap-5">
        <div className="-rotate-[0.8deg] bg-white px-6 pb-6 pt-5 shadow-[0_1px_0_rgba(0,0,0,.06),0_18px_36px_-14px_rgba(20,23,31,.4)]" style={F_PAPEL}>
          <p className="text-[19px] font-semibold leading-tight">{c.candidato}</p>
          <p className="mt-3 border-b border-[#14171F] pb-1 text-[11px] font-semibold uppercase tracking-[0.12em]">The line you are asked about</p>
          <div className="relative mt-3 pl-8">
            <span className="absolute left-0 top-0">{marca && <Marca estado={marca.estado} />}</span>
            <p className={`text-[15.5px] font-semibold leading-snug ${marca?.estado === "matizada" ? "underline decoration-wavy decoration-[#B86E00] underline-offset-4" : marca?.estado === "desmentida" ? "line-through decoration-[#D22F27]/70" : ""}`}>
              {c.puesto}
            </p>
            <p className="mt-1 text-[13.5px] text-[#555B69]">
              {c.empresa} · {c.fechas}
            </p>
            {marca && (
              <p className="mt-1">
                <Nota estado={marca.estado}>{marca.nota}</Nota>
              </p>
            )}
          </div>
        </div>
        <div className="text-[13.5px] leading-relaxed text-[#555B69]">
          <p className="font-semibold text-[#14171F]">Why you</p>
          <p className="mt-1">You were {c.coincidencia.replace(" as you", ` as ${nombre}`)}.</p>
          <p className="mt-3 font-semibold text-[#14171F]">What happens with your answers</p>
          <p className="mt-1">They go to the company that is hiring, attached to this one line. {nombre} agreed to you being asked.</p>
        </div>
      </aside>
    </main>
  );
}

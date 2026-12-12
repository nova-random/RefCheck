"use client";
// The witness conversation. An assistant asks three short questions about one line of a former colleague's
// CV; the line, on paper at the side, takes the reviewer's pen mark as the answers come.
//
// AGENT: the questions here are a fixed script (`siguiente`), so the screen can be designed and shown.
// To plug in the real agent, replace `siguiente` with a call that sends the transcript and returns the
// assistant's next message, its quick replies and, at the end, the outcome for the line.
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Conversacion } from "@/lib/candidate-area";
import { ESTADO, F_PAPEL, F_TITULAR, Marca, Nota, boton, boton2, entrada, type Estado } from "./brand";

interface Mensaje {
  de: "agente" | "testigo";
  texto: string;
}
type Paso = "inicio" | "coincidio" | "puesto" | "corrige" | "dia" | "resumen" | "enviado" | "rechazo";
interface Turno {
  paso: Paso;
  /** What the assistant says on entering the step. */
  dice: string[];
  /** Quick replies; with none, the witness types. */
  opciones: string[];
  libre: boolean;
}
interface Recogido {
  coincidio?: string;
  puesto?: string;
  correccion?: string;
  dia?: string;
}

function turno(paso: Paso, c: Conversacion, r: Recogido): Turno {
  const nombre = c.candidato.split(" ")[0];
  switch (paso) {
    case "inicio":
      return {
        paso,
        dice: [
          `Hello ${c.testigo.split(" ")[0]}. I am the assistant of Fast check, which checks CVs with the people who can vouch for them.`,
          `${c.candidato} is applying for a job and has agreed to this check. You were at ${c.empresa} at the same time, so I would like to ask you three short questions about one line of the CV. It takes about two minutes, and your answers go to the company that is hiring.`,
        ],
        opciones: ["Go ahead", "I would rather not"],
        libre: false,
      };
    case "coincidio":
      return { paso, dice: [`Thank you. First: did you work with ${nombre} at ${c.empresa}?`], opciones: ["Yes, closely", "Yes, in different teams", "No, we never worked together"], libre: false };
    case "puesto":
      return {
        paso,
        dice: [`The CV says: “${c.puesto}”, ${c.fechas}. Does that match what you remember?`],
        opciones: ["Yes, that is right", "The job was different", "The dates look off", "I am not sure"],
        libre: false,
      };
    case "corrige":
      return { paso, dice: [r.puesto === "The dates look off" ? "Roughly when was it, as you remember it?" : `What was ${nombre}'s job, as you remember it?`], opciones: [], libre: true };
    case "dia":
      return { paso, dice: [`Last one. In a sentence or two, what did ${nombre} do day to day? Skip it if you cannot say.`], opciones: ["Skip"], libre: true };
    case "resumen":
      return { paso, dice: ["That is all. This is what I will pass on, in your words. Send it?"], opciones: ["Send my answers", "Start again"], libre: false };
    case "enviado":
      return { paso, dice: [`Sent. Thank you for taking the time: it helps ${nombre} more than a line on a CV can.`], opciones: [], libre: false };
    case "rechazo":
      return { paso, dice: ["Understood. Nothing has been recorded and you will not be asked again about this."], opciones: [], libre: false };
  }
}

/** The fixed script: which step follows an answer. */
function siguiente(paso: Paso, respuesta: string, r: Recogido): { paso: Paso; r: Recogido } {
  if (paso === "inicio") return { paso: respuesta === "Go ahead" ? "coincidio" : "rechazo", r };
  if (paso === "coincidio") return { paso: respuesta.startsWith("No") ? "resumen" : "puesto", r: { ...r, coincidio: respuesta } };
  if (paso === "puesto") return { paso: respuesta === "The job was different" || respuesta === "The dates look off" ? "corrige" : "dia", r: { ...r, puesto: respuesta } };
  if (paso === "corrige") return { paso: "dia", r: { ...r, correccion: respuesta } };
  if (paso === "dia") return { paso: "resumen", r: { ...r, dia: respuesta === "Skip" ? undefined : respuesta } };
  if (paso === "resumen") return respuesta === "Start again" ? { paso: "coincidio", r: {} } : { paso: "enviado", r };
  return { paso, r };
}

/** What the answers so far do to the line on paper. */
function marcaDe(r: Recogido, testigo: string): { estado: Estado; nota: string } | null {
  if (r.coincidio?.startsWith("No")) return { estado: "pendiente", nota: `${testigo} did not work with them` };
  if (r.correccion) return { estado: "matizada", nota: `${testigo}: “${r.correccion}”` };
  if (r.puesto === "Yes, that is right") return { estado: "verificada", nota: `Confirmed by ${testigo}` };
  if (r.puesto === "I am not sure") return { estado: "pendiente", nota: `${testigo} is not sure` };
  return null;
}

export function WitnessChat({ conversacion: c }: { conversacion: Conversacion }) {
  const primero = turno("inicio", c, {});
  const [mensajes, setMensajes] = useState<Mensaje[]>(primero.dice.map((texto) => ({ de: "agente", texto })));
  const [actual, setActual] = useState<Turno>(primero);
  const [recogido, setRecogido] = useState<Recogido>({});
  const [escribiendo, setEscribiendo] = useState(false);
  const [texto, setTexto] = useState("");
  const fin = useRef<HTMLDivElement>(null);
  const espera = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Keep the latest message in view, inside the conversation only.
  useEffect(() => {
    const caja = fin.current?.parentElement;
    if (caja) caja.scrollTop = caja.scrollHeight;
  }, [mensajes, escribiendo]);
  useEffect(() => () => clearTimeout(espera.current), []);

  function responder(respuesta: string) {
    const limpia = respuesta.trim();
    if (!limpia || escribiendo) return;
    const { paso, r } = siguiente(actual.paso, limpia, recogido);
    const proximo = turno(paso, c, r);
    setMensajes((m) => [...m, { de: "testigo", texto: limpia }]);
    setRecogido(r);
    setTexto("");
    setEscribiendo(true);
    // A short pause, as if the assistant were writing.
    espera.current = setTimeout(() => {
      setMensajes((m) => [...m, ...proximo.dice.map((t) => ({ de: "agente" as const, texto: t }))]);
      setActual(proximo);
      setEscribiendo(false);
    }, 700);
  }
  function alEnviar(e: FormEvent) {
    e.preventDefault();
    responder(texto);
  }

  const marca = marcaDe(recogido, c.testigo.split(" ")[0]);
  const cerrado = actual.paso === "enviado" || actual.paso === "rechazo";
  const resumen: [string, string][] = [
    ["Worked together", recogido.coincidio ?? "—"],
    ...(recogido.puesto ? ([["The line on the CV", recogido.correccion ? `${recogido.puesto}: “${recogido.correccion}”` : recogido.puesto]] as [string, string][]) : []),
    ...(recogido.dia ? ([["Day to day", `“${recogido.dia}”`]] as [string, string][]) : []),
  ];

  return (
    <main className="mx-auto grid w-full max-w-5xl flex-1 gap-8 px-5 py-8 lg:grid-cols-[minmax(0,1fr)_340px]">
      {/* The conversation */}
      <section className="flex h-[min(680px,calc(100vh-130px))] min-h-[480px] flex-col rounded-xl border border-[#E3E4E8] bg-white" aria-label="Conversation">
        <div className="border-b border-[#E3E4E8] px-6 py-4">
          <h1 className="text-[22px] font-semibold leading-tight tracking-tight" style={F_TITULAR}>
            A question about {c.candidato}
          </h1>
          <p className="mt-1 text-[14px] text-[#555B69]">Three short questions, about two minutes. You can stop at any point.</p>
        </div>

        <div className="flex flex-1 flex-col gap-3 overflow-y-auto px-6 py-5" aria-live="polite">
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
          {actual.paso === "resumen" && !escribiendo && (
            <dl className="max-w-[85%] self-start rounded-xl border border-[#E3E4E8] px-4 py-3 text-[14.5px]">
              {resumen.map(([k, v]) => (
                <div key={k} className="flex flex-wrap gap-x-3 py-1">
                  <dt className="w-36 shrink-0 text-[#555B69]">{k}</dt>
                  <dd className="min-w-0 flex-1 font-medium">{v}</dd>
                </div>
              ))}
            </dl>
          )}
          {escribiendo && (
            <p className="self-start rounded-2xl rounded-bl-md bg-[#F1F2F5] px-4 py-3" aria-label="The assistant is writing">
              <span className="flex gap-1">
                {[0, 1, 2].map((i) => (
                  <span key={i} className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#8A90A0]" style={{ animationDelay: `${i * 120}ms` }} />
                ))}
              </span>
            </p>
          )}
          <div ref={fin} />
        </div>

        {!cerrado && (
          <div className="border-t border-[#E3E4E8] px-6 py-4">
            {actual.opciones.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {actual.opciones.map((o, i) => (
                  <button key={o} disabled={escribiendo} onClick={() => responder(o)} className={i === 0 && !actual.libre ? boton : boton2}>
                    {o}
                  </button>
                ))}
              </div>
            )}
            {actual.libre && (
              <form onSubmit={alEnviar} className={`flex gap-2 ${actual.opciones.length ? "mt-3" : ""}`}>
                <input id="witness-answer" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Write your answer" autoComplete="off" className={entrada} />
                <button type="submit" disabled={!texto.trim() || escribiendo} className={boton}>
                  Send
                </button>
              </form>
            )}
          </div>
        )}
      </section>

      {/* The line being checked, on paper */}
      <aside className="flex flex-col gap-5">
        <div className="-rotate-[0.8deg] bg-white px-6 pb-6 pt-5 shadow-[0_1px_0_rgba(0,0,0,.06),0_18px_36px_-14px_rgba(20,23,31,.4)]" style={F_PAPEL}>
          <p className="text-[19px] font-semibold leading-tight">{c.candidato}</p>
          <p className="mt-3 border-b border-[#14171F] pb-1 text-[11px] font-semibold uppercase tracking-[0.12em]">The line you are asked about</p>
          <div className="relative mt-3 pl-8">
            <span className="absolute left-0 top-0">{marca && <Marca estado={marca.estado} />}</span>
            <p className={`text-[15.5px] font-semibold leading-snug ${marca?.estado === "matizada" ? "underline decoration-wavy decoration-[#B86E00] underline-offset-4" : ""}`}>{c.puesto}</p>
            <p className="text-[13.5px] text-[#555B69]">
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
          <p className="mt-1">You were {c.coincidencia.replace(" as you", ` as ${c.candidato.split(" ")[0]}`)}.</p>
          <p className="mt-3 font-semibold text-[#14171F]">What happens with your answers</p>
          <p className="mt-1">They go to the company that is hiring, attached to this one line. {c.candidato.split(" ")[0]} agreed to you being asked.</p>
          {marca && (
            <p className="mt-3 inline-flex items-center gap-2 rounded-md border px-2.5 py-1.5 font-semibold" style={{ color: ESTADO[marca.estado].boli, borderColor: ESTADO[marca.estado].borde, background: ESTADO[marca.estado].fondo }}>
              So far: {ESTADO[marca.estado].texto.toLowerCase()}
            </p>
          )}
        </div>
      </aside>
    </main>
  );
}

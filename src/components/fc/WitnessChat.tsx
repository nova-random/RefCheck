"use client";
// The witness conversation. An assistant asks three short questions about one line of a former colleague's
// CV; the line, on paper at the side, takes the reviewer's pen mark as the answers come.
//
// A real link (lib/testigo.ts) asks the questions the recruiter approved, one by one, and sends the answers to
// POST /api/witness/reply, where they are read like any reply; the line takes its mark from that reading.
// Without questions it is the demo: a fixed script about the line, and nothing is saved.
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Conversacion } from "@/lib/candidate-area";
import type { Clasificacion } from "@/lib/referentes";
import { ESTADO, Marca, Nota, boton, boton2, entrada, type Estado } from "./brand";

interface Mensaje {
  de: "agente" | "testigo";
  texto: string;
}
type Paso = "inicio" | "coincidio" | "puesto" | "corrige" | "dia" | "pregunta" | "resumen" | "enviado" | "rechazo";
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
  /** Real questions: the one being asked, and the answers so far (null when skipped). */
  k?: number;
  respuestas?: (string | null)[];
}

const A_ESTADO: Record<Clasificacion, Estado> = { confirma: "verificada", matiza: "matizada", contradice: "desmentida", no_sabe: "pendiente" };
const cuantas = (n: number) => (n === 1 ? "one short question" : n === 2 ? "two short questions" : `${n} short questions`);

function turno(paso: Paso, c: Conversacion, r: Recogido): Turno {
  const nombre = c.candidato.split(" ")[0];
  const qs = c.preguntas;
  if (qs?.length && paso === "inicio")
    return {
      paso,
      dice: [
        `Hello ${c.testigo.split(" ")[0]}. I am the assistant of Fast check.`,
        `${c.consentimiento ? `${c.candidato} is applying for a job and has agreed to this check. ` : ""}You were at ${c.empresa} at the same time as ${nombre}, so I would like to ask you ${cuantas(qs.length)} about that time. It takes about two minutes, and your answers go to the hiring team that asked.`,
      ],
      opciones: ["Go ahead", "I would rather not"],
      libre: false,
    };
  switch (paso) {
    case "pregunta":
      return { paso, dice: [qs?.[r.k ?? 0] ?? ""], opciones: ["Skip"], libre: true };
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

/** Which step follows an answer: the approved questions in order, or the demo's fixed script. */
function siguiente(paso: Paso, respuesta: string, r: Recogido, n: number): { paso: Paso; r: Recogido } {
  if (n) {
    if (paso === "inicio") return respuesta === "Go ahead" ? { paso: "pregunta", r: { k: 0, respuestas: [] } } : { paso: "rechazo", r };
    if (paso === "pregunta") {
      const k = r.k ?? 0;
      const respuestas = [...(r.respuestas ?? [])];
      respuestas[k] = respuesta === "Skip" ? null : respuesta;
      return k + 1 < n ? { paso, r: { k: k + 1, respuestas } } : { paso: "resumen", r: { k, respuestas } };
    }
    if (paso === "resumen") return respuesta === "Start again" ? { paso: "pregunta", r: { k: 0, respuestas: [] } } : { paso: "enviado", r };
    return { paso, r };
  }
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

export function WitnessChat({ conversacion: c, token }: { conversacion: Conversacion; token?: string }) {
  const n = c.preguntas?.length ?? 0;
  const primero: Turno = c.respondida
    ? { paso: "enviado", dice: ["You already sent your answers. Thank you for taking the time!"], opciones: [], libre: false }
    : turno("inicio", c, {});
  const [mensajes, setMensajes] = useState<Mensaje[]>(primero.dice.map((texto) => ({ de: "agente", texto })));
  const [actual, setActual] = useState<Turno>(primero);
  const [recogido, setRecogido] = useState<Recogido>({});
  const [escribiendo, setEscribiendo] = useState(false);
  const [texto, setTexto] = useState("");
  const [leida, setLeida] = useState<{ estado: Estado; nota: string } | null>(null);
  const [fallo, setFallo] = useState<string | null>(null);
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
    const { paso, r } = siguiente(actual.paso, limpia, recogido, n);
    const proximo = turno(paso, c, r);
    setMensajes((m) => [...m, { de: "testigo", texto: limpia }]);
    setRecogido(r);
    setTexto("");
    setEscribiendo(true);
    setFallo(null);
    if (n && paso === "enviado") {
      void enviar(r, proximo);
      return;
    }
    // A short pause, as if the assistant were writing.
    espera.current = setTimeout(() => {
      setMensajes((m) => [...m, ...proximo.dice.map((t) => ({ de: "agente" as const, texto: t }))]);
      setActual(proximo);
      setEscribiendo(false);
    }, 700);
  }
  /** Real questions: the answers go to the hiring team, and the line takes the mark of how they were read. */
  async function enviar(r: Recogido, proximo: Turno) {
    const qs = c.preguntas ?? [];
    const respuestas = qs.map((_, k) => r.respuestas?.[k] ?? null);
    try {
      const res = await fetch("/api/witness/reply", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          token,
          texto: qs.map((q, k) => `${k + 1}. ${q}\n${respuestas[k] ?? "(skipped)"}`).join("\n\n"),
          porPregunta: respuestas,
        }),
      });
      const d = (await res.json()) as { lectura?: { clasificacion: Clasificacion; cita: string }[]; error?: string };
      if (!res.ok) throw new Error(d.error ?? "Your answers could not be sent.");
      const l = d.lectura?.find((x) => x.clasificacion === "contradice") ?? d.lectura?.find((x) => x.clasificacion !== "no_sabe") ?? d.lectura?.[0];
      if (l) setLeida({ estado: A_ESTADO[l.clasificacion], nota: l.clasificacion === "no_sabe" ? `${c.testigo.split(" ")[0]} is not sure` : `${c.testigo.split(" ")[0]}: “${l.cita}”` });
      setMensajes((m) => [...m, ...proximo.dice.map((t) => ({ de: "agente" as const, texto: t }))]);
      setActual(proximo);
    } catch (e) {
      setFallo(`${(e as Error).message} You can try again.`);
    } finally {
      setEscribiendo(false);
    }
  }
  function alEnviar(e: FormEvent) {
    e.preventDefault();
    responder(texto);
  }

  const marca = n ? leida : marcaDe(recogido, c.testigo.split(" ")[0]);
  const cerrado = actual.paso === "enviado" || actual.paso === "rechazo";
  const resumen: [string, string][] = n
    ? (c.preguntas ?? []).map((q, k) => [q, recogido.respuestas?.[k] ? `“${recogido.respuestas[k]}”` : "Skipped"])
    : [
    ["Worked together", recogido.coincidio ?? "Not stated"],
    ...(recogido.puesto ? ([["The line on the CV", recogido.correccion ? `${recogido.puesto}: “${recogido.correccion}”` : recogido.puesto]] as [string, string][]) : []),
    ...(recogido.dia ? ([["Day to day", `“${recogido.dia}”`]] as [string, string][]) : []),
  ];

  return (
    <main className="mx-auto grid w-full max-w-5xl flex-1 gap-8 px-5 py-8 lg:grid-cols-[minmax(0,1fr)_340px]">
      {/* The conversation */}
      <section className="flex h-[min(680px,calc(100vh-130px))] min-h-[480px] flex-col rounded-panel border border-rule bg-surface" aria-label="Conversation">
        <div className="border-b border-rule px-6 py-4">
          <h1 className="text-[22px] font-semibold leading-tight tracking-[-0.02em]">
            A question about {c.candidato}
          </h1>
          <p className="mt-1 text-[14px] text-muted">
            {n ? cuantas(n).replace(/^./, (x) => x.toUpperCase()) : "Three short questions"}, about two minutes. You can stop at any point.
          </p>
        </div>

        <div className="flex flex-1 flex-col gap-3 overflow-y-auto px-6 py-5" aria-live="polite">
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
          {actual.paso === "resumen" && !escribiendo && (
            <dl className="max-w-[85%] self-start rounded-panel border border-rule px-4 py-3 text-[14.5px]">
              {resumen.map(([k, v]) => (
                <div key={k} className="flex flex-wrap gap-x-3 py-1">
                  <dt className={n ? "w-full text-muted" : "w-36 shrink-0 text-muted"}>{k}</dt>
                  <dd className="min-w-0 flex-1 font-medium">{v}</dd>
                </div>
              ))}
            </dl>
          )}
          {fallo && (
            <p role="alert" className="self-start text-[14.5px] font-medium text-risk">
              {fallo}
            </p>
          )}
          {escribiendo && (
            <p className="self-start rounded-panel rounded-bl-md bg-none-tint px-4 py-3" aria-label="The assistant is writing">
              <span className="text-[13px] text-muted">Writing…</span>
            </p>
          )}
          <div ref={fin} />
        </div>

        {!cerrado && (
          <div className="border-t border-rule px-6 py-4">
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
        <div className="rounded-panel border border-rule bg-surface px-6 pb-6 pt-5">
          <p className="text-[19px] font-semibold leading-tight">{c.candidato}</p>
          <p className="mt-3 border-b border-ink pb-1 text-[13px] font-semibold text-muted">The line you are asked about</p>
          <div className="relative mt-3 pl-8">
            <span className="absolute left-0 top-0">{marca && <Marca estado={marca.estado} />}</span>
            <p className={`text-[15.5px] font-semibold leading-snug ${marca?.estado === "matizada" ? "underline decoration-wavy decoration-review underline-offset-4" : ""}`}>{c.puesto}</p>
            <p className="text-[13.5px] text-muted">
              {c.empresa} · {c.fechas}
            </p>
            {marca && (
              <p className="mt-1">
                <Nota estado={marca.estado}>{marca.nota}</Nota>
              </p>
            )}
          </div>
        </div>
        <div className="text-[13.5px] leading-relaxed text-muted">
          <p className="font-semibold text-ink">Why you</p>
          <p className="mt-1">You were {c.coincidencia.replace(" as you", ` as ${c.candidato.split(" ")[0]}`)}.</p>
          <p className="mt-3 font-semibold text-ink">What happens with your answers</p>
          <p className="mt-1">
            They go to the hiring team that asked, attached to this part of the CV.
            {c.consentimiento && ` ${c.candidato.split(" ")[0]} agreed to you being asked.`}
          </p>
          {marca && (
            <p className="mt-3 inline-flex items-center gap-2 rounded-control border px-2.5 py-1.5 font-semibold" style={{ color: ESTADO[marca.estado].boli, borderColor: ESTADO[marca.estado].borde, background: ESTADO[marca.estado].fondo }}>
              So far: {ESTADO[marca.estado].texto.toLowerCase()}
            </p>
          )}
        </div>
      </aside>
    </main>
  );
}

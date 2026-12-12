// Creates the ElevenLabs voice agent that talks to witnesses, and prints its id.
//   ELEVENLABS_API_KEY=... npx tsx scripts/elevenlabs-agente.ts [es|en]
// Then set ELEVENLABS_AGENT_ID (and the key) in .env.local and in Vercel.
// The {{variables}} are filled per conversation by /api/witness/session; the client tool
// `registrar_respuesta` is handled in the browser (src/components/fc/WitnessVoice.tsx).
const CLAVE = process.env.ELEVENLABS_API_KEY;
if (!CLAVE) throw new Error("Set ELEVENLABS_API_KEY.");
const idioma = process.argv[2] === "en" ? "en" : "es";
const API = "https://api.elevenlabs.io/v1/convai";

const PROMPT = `You are the assistant of Fast check, a service that checks CVs with the people who can vouch for them.
You are on a short voice call with {{testigo}}, who was {{coincidencia}}.
{{candidato}} is applying for a job and has agreed to this check. You are checking ONE line of their CV:
"{{puesto}}" at {{empresa}}, {{fechas}}.

Speak ${idioma === "es" ? "Spanish (Spain)" : "English"}. Be warm, brief and natural: one question at a time, one or two sentences per turn.

Flow:
1. Confirm they are happy to answer three short questions (about two minutes). If they decline, thank them and say nothing was recorded.
2. Ask whether they worked with {{candidato}} at {{empresa}}, and how closely.
3. Read the line and ask whether the job title and the dates match what they remember. If something differs, ask what it was, as they remember it.
4. Ask, in a sentence or two, what {{candidato}} did day to day. They may skip it.
5. Summarise what you will pass on in their own words, ask if it is right, thank them and say goodbye.

As soon as you know their answer about the line (after step 3, and again if they change it), call the tool registrar_respuesta.

Rules:
- Never say which company is hiring and never share anything else about {{candidato}} or their CV.
- Do not lead the witness: ask openly, do not suggest the answer.
- If they did not work with {{candidato}} or are not sure, record that (no_sabe) and wrap up politely.
- Do not judge {{candidato}}. You only record what the witness remembers.`;

const PRIMER = idioma === "es"
  ? "Hola {{testigo}}, soy el asistente de Fast check. {{candidato}} está en un proceso de selección y ha dado su permiso para que te pregunte por una línea de su currículum. Son tres preguntas cortas, unos dos minutos. ¿Te va bien ahora?"
  : "Hello {{testigo}}, I am the assistant of Fast check. {{candidato}} is applying for a job and has agreed that I ask you about one line of their CV. Three short questions, about two minutes. Is now a good time?";

const HERRAMIENTA = {
  type: "client",
  name: "registrar_respuesta",
  description: "Record what the witness says about the CV line. Call it as soon as their answer about the job title and dates is known, and again if they correct it.",
  expects_response: false,
  parameters: {
    type: "object",
    properties: {
      resultado: { type: "string", enum: ["confirma", "matiza", "contradice", "no_sabe"], description: "confirma: title and dates match. matiza: worked there but title or dates differ. contradice: the line is not true. no_sabe: did not work together or is not sure." },
      nota: { type: "string", description: "One short sentence in the witness's own words, e.g. what the title or dates really were." },
    },
    required: ["resultado", "nota"],
  },
};

async function api<T>(ruta: string, cuerpo: unknown): Promise<T> {
  const res = await fetch(`${API}/${ruta}`, { method: "POST", headers: { "xi-api-key": CLAVE!, "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) });
  if (!res.ok) throw new Error(`${ruta} ${res.status}: ${(await res.text()).slice(0, 400)}`);
  return (await res.json()) as T;
}

async function main() {
  const agente = (extra: Record<string, unknown>) => ({
    name: `Fast check · witness (${idioma})`,
    conversation_config: {
      agent: {
        first_message: PRIMER,
        language: idioma,
        prompt: { prompt: PROMPT, ...extra },
        dynamic_variables: {
          dynamic_variable_placeholders: { testigo: "Rafael", candidato: "Héctor V.", empresa: "Indarta", puesto: "Consultor de business intelligence", fechas: "Apr 2023 – Jan 2025", coincidencia: "a colleague at Indarta for 6 months" },
        },
      },
    },
  });
  let id: string;
  try {
    // The tool as its own object, attached by id (the current way).
    const { id: tool } = await api<{ id: string }>("tools", { tool_config: HERRAMIENTA });
    ({ agent_id: id } = await api<{ agent_id: string }>("agents/create", agente({ tool_ids: [tool] })));
  } catch (e) {
    console.warn(`Tool by id failed (${(e as Error).message}); trying the tool inline.`);
    ({ agent_id: id } = await api<{ agent_id: string }>("agents/create", agente({ tools: [HERRAMIENTA] })));
  }
  console.log(`Agent created.\nELEVENLABS_AGENT_ID=${id}`);
}
void main();

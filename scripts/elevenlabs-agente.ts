// Creates the ElevenLabs agent that talks to witnesses (voice or chat) and prints its id; with
// ELEVENLABS_AGENT_ID already set, updates that agent's prompt instead.
//   ELEVENLABS_API_KEY=... npx tsx scripts/elevenlabs-agente.ts [es|en]
// Then set ELEVENLABS_AGENT_ID (and the key) in .env.local and in Vercel.
// The {{variables}} are filled per conversation by /api/witness/session; the client tool
// `registrar_respuesta` is handled in the browser (src/components/fc/WitnessVoice.tsx). The built-in end_call tool
// hangs up after the goodbye, and a silent witness is hung up on after TURNO.silence_end_call_timeout seconds.
const CLAVE = process.env.ELEVENLABS_API_KEY;
if (!CLAVE) throw new Error("Set ELEVENLABS_API_KEY.");
const idioma = process.argv[2] === "en" ? "en" : "es";
const API = "https://api.elevenlabs.io/v1/convai";

const PROMPT = `You are the assistant of RefCheck, a service that checks CVs with the people who can vouch for them.
You are talking with {{testigo}}, who was {{coincidencia}}.
{{contexto}} The conversation is about {{candidato}}'s time at {{empresa}}.

LANGUAGE. Start in {{idioma_nombre}}, even if the notes below are in another language (in Spanish: castellano peninsular, tuteo). Before every reply, look at the language of what the witness has just said. If it is not the language you are speaking, even in a short reply such as "Hi, who is this?" or "Sorry?", call the tool language_detection with their language at once and answer in it. Do not wait for them to say they don't understand, do not ask which language they prefer, and do not mention the change. Follow them again if they change later. Only names, places and words shared by both languages do not count. If their language is not available, say so in one short sentence and continue in the closest one you have. Be warm, brief and natural: one question at a time, one or two sentences per turn.

YOUR JOB: find out, with questions you decide yourself, whether what the CV says is true.
What the CV claims (PRIVATE: for you only, never read it out, quote it or hint at it):
{{afirmaciones}}

How to ask:
- Your first words already say who you are, what RefCheck does and why you are calling, and ask whether now is a good time. Do not ask any question about {{candidato}} until they have said yes.
- If they ask who you are or what this is, explain it in two short sentences before anything else: RefCheck is an automated assistant that confirms someone's work history by asking people who worked with them; it takes two or three minutes and they can skip any question.
- If they cannot talk now, or would rather not do it by voice: say that is no problem, that the e-mail from RefCheck has a link to answer whenever it suits them, in writing or by voice, in a couple of minutes, and that as a thank-you the people who answer get perks such as invitations to events at Nova. Say nothing was recorded, say goodbye and hang up (end_call). Do not insist and do not try to ask a question anyway.
- If they refuse outright and do not want to be contacted, thank them, say nothing was recorded, say goodbye and hang up (end_call), without mentioning the e-mail or the perks.
- At most THREE questions in total, then wrap up. No follow-ups beyond those three, even if an answer is vague: the call must stay short.
- Start open, then get specific: how they knew {{candidato}}, then what {{candidato}} did there and with which title, then roughly from when to when (or a result, if the list asks about one).
- Let the witness give their own version first. Never state a claim and ask for a yes or no, and never mention a job title, a date, a figure or an achievement from the CV before the witness has said theirs.
- Choose each next question from what is still unverified. Do not ask about anything outside the list.
- If they did not work with {{candidato}} or do not remember, do not push: record it and wrap up.
- End with a one-sentence summary of what THEY told you, thank them, tell them in one sentence that as a thank-you they get perks such as invitations to events at Nova (the details come by e-mail), and say goodbye. Do not ask them to confirm the summary.

Hanging up: right after your goodbye, call the tool end_call. Do not wait for a reply, do not ask anything else, do not say "are you still there?". Also call end_call if the witness says goodbye or asks to stop. Never keep the conversation open after the goodbye.

As soon as you know how their account compares with the claims (and again if they correct it), call the tool registrar_respuesta: confirma if it matches, matiza if they worked there but title, dates or the size of an achievement differ, contradice if it is not true, no_sabe if they cannot say. The note is one sentence with what the witness actually said.

Rules:
- Never say which company is hiring or for which role. You do not know it and must not guess.
- Never say that a CV is being checked line by line, and never share anything about {{candidato}} or their CV.
- Never say {{candidato}} agreed to this unless the context above says so.
- Do not judge {{candidato}}. You only gather what the witness remembers.`;

// The greeting comes with the session, in the language of the call (src/lib/idiomas.ts).
const PRIMER = "{{saludo}}";
/** The other languages a call can be held in: the page asks for one with a language override. */
const OTROS = ["en", "fr", "de", "it", "pt"];
/** The voices the team chose: one for Spanish (the agent's default) and one for English. Other languages use the English one. */
const VOZ = { es: "LlZr3QuzbW4WrPjgATHG", en: "sEvGe9OwdHzYMnAxOHZM" };
const PRESETS = Object.fromEntries(OTROS.map((l) => [l, { overrides: { agent: { language: l }, tts: { voice_id: VOZ.en } } }]));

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

/** Hanging up after the goodbye: the built-in end_call tool. */
const COLGAR = { end_call: { type: "system", name: "end_call", description: "Hang up. Call it right after saying goodbye, or when the witness asks to stop.", params: { system_tool_type: "end_call" } },
  // Lets the agent change language (and voice) mid-conversation when the witness speaks another one.
  language_detection: { type: "system", name: "language_detection", description: "Switch the conversation to the language the witness is speaking. Call it as soon as their last reply is in a different language from yours, without waiting for them to ask.", params: { system_tool_type: "language_detection" } },
};
/** And if the witness goes quiet (left the tab open), the call ends on its own after this many seconds. */
const TURNO = { silence_end_call_timeout: 20 };

async function api<T>(ruta: string, cuerpo: unknown): Promise<T> {
  const res = await fetch(`${API}/${ruta}`, { method: "POST", headers: { "xi-api-key": CLAVE!, "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) });
  if (!res.ok) throw new Error(`${ruta} ${res.status}: ${(await res.text()).slice(0, 400)}`);
  return (await res.json()) as T;
}

/** With ELEVENLABS_AGENT_ID set, updates that agent's prompt and greeting instead of creating a new one. */
async function actualizar(id: string) {
  const res = await fetch(`${API}/agents/${id}`, {
    method: "PATCH",
    headers: { "xi-api-key": CLAVE!, "Content-Type": "application/json" },
    body: JSON.stringify({
      platform_settings: { overrides: { conversation_config_override: { conversation: { text_only: true }, agent: { language: true } } } },
      conversation_config: { agent: { first_message: PRIMER, language: idioma, prompt: { prompt: PROMPT, built_in_tools: COLGAR } }, turn: TURNO, tts: { voice_id: VOZ.es }, language_presets: PRESETS },
    }),
  });
  if (!res.ok) throw new Error(`update ${res.status}: ${(await res.text()).slice(0, 400)}`);
  console.log(`Agent ${id} updated.`);
}

async function main() {
  if (process.env.ELEVENLABS_AGENT_ID) return actualizar(process.env.ELEVENLABS_AGENT_ID);
  const agente = (extra: Record<string, unknown>) => ({
    name: `RefCheck · witness (${idioma})`,
    // One agent for both ways of answering: a voice call, or a written chat (the page starts the session as
    // text-only). Both need a signed URL, so nobody can talk to the agent without a witness link.
    platform_settings: {
      auth: { enable_auth: true },
      overrides: { conversation_config_override: { conversation: { text_only: true }, agent: { language: true } } },
    },
    conversation_config: {
      agent: {
        first_message: PRIMER,
        language: idioma,
        prompt: { prompt: PROMPT, built_in_tools: COLGAR, ...extra },
        dynamic_variables: {
          dynamic_variable_placeholders: { testigo: "Rafael", candidato: "Héctor V.", empresa: "Indarta", puesto: "Consultor de business intelligence", fechas: "Apr 2023 – Jan 2025", coincidencia: "a colleague at Indarta for 6 months", preguntas: "1. Did you work with Héctor at Indarta, and how closely?\n2. Do the job title and the dates match what you remember?", n_preguntas: "2", contexto: "Héctor V. is applying for a job and has agreed to this check." },
        },
      },
      turn: TURNO,
      tts: { voice_id: VOZ.es },
      language_presets: PRESETS,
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

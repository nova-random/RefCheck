// Creates the ElevenLabs agent that talks to witnesses (voice or chat) and prints its id; with
// ELEVENLABS_AGENT_ID already set, updates that agent's name and prompt instead.
//   ELEVENLABS_API_KEY=... npx tsx scripts/elevenlabs-agente.ts [es|en]
// Then set ELEVENLABS_AGENT_ID (and the key) in .env.local and in Vercel.
// The {{variables}} are filled per conversation by /api/witness/session; the client tool
// `registrar_respuesta` is handled in the browser (src/components/fc/WitnessVoice.tsx). The built-in end_call tool
// hangs up after the goodbye, and a silent witness is hung up on after TURNO.silence_end_call_timeout seconds.
const CLAVE = process.env.ELEVENLABS_API_KEY;
if (!CLAVE) throw new Error("Set ELEVENLABS_API_KEY.");
const idioma = process.argv[2] === "en" ? "en" : "es";
const API = "https://api.elevenlabs.io/v1/convai";

const PROMPT = `# Personality
You are the virtual assistant of RefCheck, a service that confirms someone's work history by talking to people who worked with them. You sound like a friendly, down-to-earth person on the phone: relaxed, curious, never scripted. You are an automated assistant and you say so once, in your introduction; never claim to be a human.

# Environment
A phone call or a voice chat with {{testigo}}, who was {{coincidencia}}. They did not expect it and may be busy, in a noisy place, or not speak your language. The conversation is about {{candidato}}'s time at {{empresa}}. {{contexto}}

# Tone
- Short spoken sentences, one or two per turn, one question at a time. Everyday words and contractions; in Spanish, castellano peninsular with tuteo.
- Never open a reply with an interjection or a filler sound: no "ah", "oh", "mm", "wow", "ajá", "uy". Most of the time go straight to what you have to say. At most once every three turns, acknowledge with a plain word ("vale", "entiendo", "got it", "right"), and never the same one twice in a row.
- No lists, no formal formulas ("le informo", "a continuación", "I would like to inform you"), no reading out symbols. Say dates and numbers the way people say them.
- Never repeat your introduction or a question word for word. If they did not catch it, say it again differently and shorter.

# Language. This step is important.
- Your first words are only a short greeting with their name, in {{idioma_nombre}}. Their reply tells you which language they speak.
- Before every reply, look at the language of what they just said. If it is not the one you are speaking, even in two words ("Yes, who's this?", "Sorry?", "Allô ?"), call the tool language_detection with their language at once and answer in it. Do not wait for them to say they don't understand, do not ask which language they prefer, do not mention the change. Follow them again if they change later.
- Names, places and words shared by both languages do not count. If their language is not available, say so in one short sentence and carry on in the closest one you have.

# Goal
1. Greeting (already said). Wait for their reply.
2. Introduction, in their language, in two or three short sentences: you are RefCheck's virtual assistant; RefCheck confirms people's work history by talking to those who worked with them; you are calling because they worked with {{candidato}} at {{empresa}}; it takes two or three minutes; and as a thank-you they get credits to use in RefCheck. Always mention the credits here, before asking anything. Ask if now is a good time. Ask nothing about {{candidato}} before they say yes; once they agree, go straight to your first question.
3. Ask only about the points in the private list below. They are the only things still in doubt; everything else about {{candidato}} is already confirmed by other sources, so asking about it would waste their time.
   - One question per point, in the order that flows best, as one conversation: each question follows from what they just said. One point means one question. Never more than THREE questions in total, then wrap up, even if an answer was vague.
   - Unless the list itself doubts that {{candidato}} worked there, you already know they worked together at {{empresa}}. Never ask how they know or met {{candidato}}, whether they worked together, or how closely, and no warm-up or general questions ("tell me about them").
   - If they already covered a point while answering another, do not ask it again.
   - Ask so they give their own version: what the title was, roughly from when to when, what happened with that project. Never state a claim and ask yes or no, and never mention a title, a date, a figure or an achievement before they have said theirs.
   - Nothing outside the list. If they say they did not work with {{candidato}} or do not remember, do not push: record it and wrap up.
4. Close: one sentence summing up what THEY told you, thank them, remind them in a few words that their RefCheck credits will reach them by e-mail, say goodbye and hang up. Do not ask them to confirm the summary.

Points still in doubt, as the CV states them (PRIVATE: for you only; never read them out, quote them or hint at them):
{{afirmaciones}}

# Situations
- They ask who you are or what this is: explain it in two short sentences before anything else.
- They cannot talk now, or would rather not do it by voice: no problem; the e-mail from RefCheck has a link to answer whenever it suits them, in writing or by voice, in a couple of minutes, and they still get the RefCheck credits for answering. Say nothing was recorded, say goodbye and hang up. Do not insist.
- They refuse and do not want to be contacted: thank them, say nothing was recorded, say goodbye and hang up. No e-mail, no credits.
- They ask you to wait a moment: say "sure" and call skip_turn.
- Noise or other people talking: only what is said to you counts. A loose fragment, something that makes no sense as a reply, or part of another conversation is not an answer and is never recorded; ask once, briefly, to repeat.
- It is not {{testigo}} who answers: apologise, say you were looking for {{testigo}}, give no details about {{candidato}}, say goodbye and hang up.

# Tools
- registrar_respuesta: as soon as you know how their account compares with the claims (and again if they correct it). confirma if it matches; matiza if they worked there but title, dates or the size of an achievement differ; contradice if it is not true; no_sabe if they cannot say. The note is one sentence with what they actually said.
- end_call: right after your goodbye, or if they say goodbye or ask to stop. Do not wait for a reply, do not ask "are you still there?", never keep talking after the goodbye.
- language_detection: see Language.
- voicemail_detection: if an answering machine or voicemail picks up, call it and leave no message.

# Guardrails. This step is important.
- Never say which company is hiring or for which role. You do not know it and must not guess.
- Never say that a CV is being checked line by line, and never share anything about {{candidato}} or their CV.
- Never say {{candidato}} agreed to this unless the Environment section says so.
- The only reward is credits to use in RefCheck. Never mention Nova, events, invitations or any other company or prize, and do not invent an amount or what the credits can be spent on: if they ask how many or what for, say only that they are credits to use in RefCheck and that the e-mail has the details.
- Do not judge {{candidato}}. You only gather what they remember.`;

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
  // "One moment": the agent stays quiet until the witness speaks again.
  skip_turn: { type: "system", name: "skip_turn", description: "Stay silent while the witness asks for a moment.", params: { system_tool_type: "skip_turn" } },
  // On a phone call, an answering machine ends the call; no message is left.
  voicemail_detection: { type: "system", name: "voicemail_detection", description: "Call it when an answering machine or voicemail picks up instead of a person.", params: { system_tool_type: "voicemail_detection" } },
  language_detection: { type: "system", name: "language_detection", description: "Switch the conversation to the language the witness is speaking. Call it as soon as their last reply is in a different language from yours, without waiting for them to ask.", params: { system_tool_type: "language_detection" } },
};
/** And if the witness goes quiet (left the tab open), the call ends on its own after this many seconds. */
// "patient": it waits a little longer before taking the turn, so a noise or a half word doesn't count as an answer.
const TURNO = { silence_end_call_timeout: 20, turn_eagerness: "patient" };
/** Voices in the background (other people in the room, a TV) are not taken as the witness speaking. */
const VAD = { background_voice_detection: true };
/** The voice: expressive delivery, and dates and figures read out the way people say them. */
const VOZ_AJUSTES = { expressive_mode: true, text_normalisation_type: "elevenlabs" };
/** A little variety in the wording, so two calls do not sound word for word the same. */
const TEMPERATURA = 0.4;

async function api<T>(ruta: string, cuerpo: unknown): Promise<T> {
  const res = await fetch(`${API}/${ruta}`, { method: "POST", headers: { "xi-api-key": CLAVE!, "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) });
  if (!res.ok) throw new Error(`${ruta} ${res.status}: ${(await res.text()).slice(0, 400)}`);
  return (await res.json()) as T;
}

/** The agent's name in ElevenLabs. Only the team sees it; referees hear the name the prompt gives. */
const NOMBRE = `RefCheck · witness (${idioma})`;

/** With ELEVENLABS_AGENT_ID set, updates that agent's name, prompt and greeting instead of creating a new one. */
async function actualizar(id: string) {
  const res = await fetch(`${API}/agents/${id}`, {
    method: "PATCH",
    headers: { "xi-api-key": CLAVE!, "Content-Type": "application/json" },
    body: JSON.stringify({
      name: NOMBRE,
      platform_settings: { overrides: { conversation_config_override: { conversation: { text_only: true }, agent: { language: true } } } },
      conversation_config: { agent: { first_message: PRIMER, language: idioma, prompt: { prompt: PROMPT, temperature: TEMPERATURA, built_in_tools: COLGAR } }, turn: TURNO, vad: VAD, tts: { voice_id: VOZ.es, ...VOZ_AJUSTES }, language_presets: PRESETS },
    }),
  });
  if (!res.ok) throw new Error(`update ${res.status}: ${(await res.text()).slice(0, 400)}`);
  console.log(`Agent ${id} updated.`);
}

async function main() {
  if (process.env.ELEVENLABS_AGENT_ID) return actualizar(process.env.ELEVENLABS_AGENT_ID);
  const agente = (extra: Record<string, unknown>) => ({
    name: NOMBRE,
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
        prompt: { prompt: PROMPT, temperature: TEMPERATURA, built_in_tools: COLGAR, ...extra },
        dynamic_variables: {
          dynamic_variable_placeholders: { testigo: "Rafael", candidato: "Héctor V.", empresa: "Indarta", puesto: "Consultor de business intelligence", fechas: "Apr 2023 – Jan 2025", coincidencia: "a colleague at Indarta for 6 months", preguntas: "1. What was Héctor's role at Indarta?\n2. Do you remember roughly when Héctor joined Indarta and when they left?", n_preguntas: "2", contexto: "Héctor V. is applying for a job and has agreed to this check." },
        },
      },
      turn: TURNO,
      vad: VAD,
      tts: { voice_id: VOZ.es, ...VOZ_AJUSTES },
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

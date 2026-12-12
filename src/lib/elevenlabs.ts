// The witness conversation by voice, with an ElevenLabs agent (Agents Platform).
// Server only: the API key never reaches the browser, which gets a short-lived signed URL instead.
// Needs ELEVENLABS_API_KEY and ELEVENLABS_AGENT_ID (create the agent with scripts/elevenlabs-agente.ts).
// Without them the witness page falls back to the scripted text conversation.
const CLAVE = process.env.ELEVENLABS_API_KEY;
const AGENTE = process.env.ELEVENLABS_AGENT_ID;

export const hayVoz = Boolean(CLAVE && AGENTE);

/** A signed URL to open one conversation with the agent. */
export async function urlFirmada(): Promise<string> {
  if (!hayVoz) throw new Error("The voice agent isn't set up on this server.");
  const res = await fetch(`https://api.elevenlabs.io/v1/convai/conversation/get-signed-url?agent_id=${encodeURIComponent(AGENTE!)}`, {
    headers: { "xi-api-key": CLAVE! },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`ElevenLabs ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const { signed_url } = (await res.json()) as { signed_url?: string };
  if (!signed_url) throw new Error("ElevenLabs returned no signed URL.");
  return signed_url;
}

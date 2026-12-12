// The languages a witness conversation can be held in (the ElevenLabs agent has a preset for each:
// scripts/elevenlabs-agente.ts). The page offers them; the default comes from what we know about the
// referee (their languages in Nova, when the contacts agent found them) or else from their browser.

export const IDIOMAS = [
  { id: "es", nombre: "Español", enIngles: "Spanish from Spain" },
  { id: "en", nombre: "English", enIngles: "English" },
  { id: "fr", nombre: "Français", enIngles: "French" },
  { id: "de", nombre: "Deutsch", enIngles: "German" },
  { id: "it", nombre: "Italiano", enIngles: "Italian" },
  { id: "pt", nombre: "Português", enIngles: "Portuguese" },
] as const;

export type Idioma = (typeof IDIOMAS)[number]["id"];

/** A language code or name ("en-GB", "English", "inglés") as one of ours, or null. */
export function idiomaDe(valor: string | null | undefined): Idioma | null {
  const v = (valor ?? "").trim().toLowerCase();
  if (!v) return null;
  const porNombre: Record<string, Idioma> = {
    spanish: "es", español: "es", espanol: "es", castellano: "es",
    english: "en", inglés: "en", ingles: "en",
    french: "fr", francés: "fr", frances: "fr", français: "fr",
    german: "de", alemán: "de", aleman: "de", deutsch: "de",
    italian: "it", italiano: "it",
    portuguese: "pt", portugués: "pt", portugues: "pt", português: "pt",
  };
  return porNombre[v] ?? IDIOMAS.find((i) => v === i.id || v.startsWith(`${i.id}-`))?.id ?? null;
}

/** The assistant's first words, in the language of the call. */
export function saludo(idioma: Idioma, testigo: string, candidato: string, empresa: string): string {
  const t = testigo.split(" ")[0];
  switch (idioma) {
    case "en":
      return `Hello ${t}, I'm the Fast check assistant. It's about ${candidato}, whom you worked with at ${empresa}. Just a few questions, two or three minutes. Is now a good time?`;
    case "fr":
      return `Bonjour ${t}, je suis l'assistant de Fast check. Je vous contacte au sujet de ${candidato}, avec qui vous avez travaillé chez ${empresa}. Quelques questions seulement, deux ou trois minutes. C'est un bon moment ?`;
    case "de":
      return `Hallo ${t}, ich bin der Assistent von Fast check. Es geht um ${candidato}, mit dem Sie bei ${empresa} zusammengearbeitet haben. Nur ein paar Fragen, zwei oder drei Minuten. Passt es gerade?`;
    case "it":
      return `Ciao ${t}, sono l'assistente di Fast check. Ti contatto per ${candidato}, con cui hai lavorato in ${empresa}. Solo qualche domanda, due o tre minuti. È un buon momento?`;
    case "pt":
      return `Olá ${t}, sou o assistente da Fast check. É sobre ${candidato}, com quem trabalhou na ${empresa}. São só algumas perguntas, dois ou três minutos. Pode ser agora?`;
    default:
      return `Hola ${t}, soy el asistente de Fast check. Te contacto por ${candidato}, con quien coincidiste en ${empresa}. Serán unas pocas preguntas, dos o tres minutos. ¿Te va bien ahora?`;
  }
}

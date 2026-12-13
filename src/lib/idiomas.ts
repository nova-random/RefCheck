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

/**
 * The assistant's first words: only a greeting with the referee's name. Their reply shows which language they
 * speak, and the assistant introduces itself in that one (scripts/elevenlabs-agente.ts), so nobody hears a long
 * explanation in a language they don't understand. The candidate and the company come in that introduction.
 */
export function saludo(idioma: Idioma, testigo: string): string {
  const t = testigo.split(" ")[0];
  switch (idioma) {
    case "en":
      return `Hi, is this ${t}?`;
    case "fr":
      return `Bonjour, c'est bien ${t} ?`;
    case "de":
      return `Hallo, spreche ich mit ${t}?`;
    case "it":
      return `Ciao, parlo con ${t}?`;
    case "pt":
      return `Olá, falo com ${t}?`;
    default:
      return `Hola, ¿hablo con ${t}?`;
  }
}

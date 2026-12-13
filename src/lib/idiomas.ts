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
  // Who is calling and what for, before any question: the name, what RefCheck does, why them, how long.
  switch (idioma) {
    case "en":
      return `Hello ${t}, I'm the virtual assistant of RefCheck. We help confirm people's work history by talking to those who worked with them. I'm getting in touch because you worked with ${candidato} at ${empresa}, and I'd like to ask you a few short questions, two or three minutes. Is now a good time?`;
    case "fr":
      return `Bonjour ${t}, je suis l'assistant virtuel de RefCheck. Nous aidons à confirmer le parcours professionnel d'une personne en parlant avec ceux qui ont travaillé avec elle. Je vous contacte parce que vous avez travaillé avec ${candidato} chez ${empresa}, et j'aimerais vous poser quelques questions courtes, deux ou trois minutes. C'est un bon moment ?`;
    case "de":
      return `Hallo ${t}, ich bin der virtuelle Assistent von RefCheck. Wir helfen dabei, den beruflichen Werdegang einer Person zu bestätigen, indem wir mit früheren Kolleginnen und Kollegen sprechen. Ich melde mich, weil Sie mit ${candidato} bei ${empresa} zusammengearbeitet haben, und würde Ihnen gern ein paar kurze Fragen stellen, zwei oder drei Minuten. Passt es gerade?`;
    case "it":
      return `Ciao ${t}, sono l'assistente virtuale di RefCheck. Aiutiamo a confermare il percorso professionale di una persona parlando con chi ha lavorato con lei. Ti contatto perché hai lavorato con ${candidato} in ${empresa}, e vorrei farti qualche domanda breve, due o tre minuti. È un buon momento?`;
    case "pt":
      return `Olá ${t}, sou o assistente virtual da RefCheck. Ajudamos a confirmar o percurso profissional de uma pessoa falando com quem trabalhou com ela. Estou a contactá-lo porque trabalhou com ${candidato} na ${empresa}, e gostava de lhe fazer algumas perguntas curtas, dois ou três minutos. Pode ser agora?`;
    default:
      return `Hola ${t}, soy el asistente virtual de RefCheck. Ayudamos a confirmar la trayectoria profesional de una persona hablando con quienes trabajaron con ella. Te contacto porque coincidiste con ${candidato} en ${empresa}, y me gustaría hacerte unas pocas preguntas cortas, dos o tres minutos. ¿Te va bien ahora?`;
  }
}

// What the voice agent is told at the start of each conversation with a referee: the {{variables}} of its prompt
// (scripts/elevenlabs-agente.ts) and the language of the call. The same for the witness page (/api/witness/session)
// and for a phone call (lib/llamada.ts).
import type { Conversacion } from "./candidate-area";
import { IDIOMAS, idiomaDe, saludo, type Idioma } from "./idiomas";

export function variablesTestigo(c: Conversacion, pedido?: string | null): { idioma: Idioma; variables: Record<string, string> } {
  const nombre = c.candidato.split(" ")[0];
  // The language of the call: the one chosen on the page, else the referee's own, else Spanish.
  const idioma = idiomaDe(pedido ?? null) ?? idiomaDe(c.idioma) ?? "es";
  const preguntas = c.preguntas ?? [
    `Did you work with ${nombre} at ${c.empresa}, and how closely?`,
    `The CV says "${c.puesto}" at ${c.empresa}, ${c.fechas}. Do the job title and the dates match what you remember? If not, what were they?`,
    `In a sentence or two, what did ${nombre} do day to day? They may skip it.`,
  ];
  return {
    idioma,
    variables: {
      idioma_nombre: IDIOMAS.find((i) => i.id === idioma)!.enIngles,
      saludo: saludo(idioma, c.testigo, c.candidato, c.empresa),
      testigo: c.testigo,
      candidato: c.candidato,
      empresa: c.empresa,
      puesto: c.puesto,
      fechas: c.fechas,
      coincidencia: c.coincidencia,
      // What the agent has to verify with questions of its own. It never reads these out.
      afirmaciones: (c.afirmaciones ?? [`Job title: ${c.puesto}`, `Dates: ${c.fechas}`, `Worked there: at ${c.empresa}`]).map((a, k) => `${k + 1}. ${a}`).join("\n"),
      preguntas: preguntas.map((p, k) => `${k + 1}. ${p}`).join("\n"),
      n_preguntas: String(preguntas.length),
      // Only say the candidate agreed when they did.
      contexto: c.consentimiento
        ? `${c.candidato} is applying for a job and has agreed to this check.`
        : `The hiring team of a company would like to hear how ${c.testigo} remembers working with ${c.candidato}.`,
    },
  };
}

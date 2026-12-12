// The Claude calls: read the CV into claims, judge its achievements, write the recruiter's summary, read job postings.
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import type { JuezLogros, VeredictoLogro } from "./evaluar";
import type { CvClaims, ResultadoCheck } from "./types";

const MODEL = "claude-opus-5-5";

export const hayClave = () => Boolean(process.env.ANTHROPIC_API_KEY);

let cliente: Anthropic | null = null;
const client = () => (cliente ??= new Anthropic());

/** Server-side fallback: if a safety classifier declines, the API reruns the request on another model. */
const FALLBACK: { betas: Anthropic.Beta.AnthropicBeta[]; fallbacks: "default" } = {
  betas: ["server-side-fallback-2026-07-01"],
  fallbacks: "default",
};

const ClaimsSchema = z.object({
  nombre: z.string().describe("Full name exactly as it appears in the CV"),
  titular: z.string().nullable().describe("Headline or current job title the CV claims, as written"),
  ciudad: z.string().nullable(),
  anos_experiencia_declarados: z
    .number()
    .nullable()
    .describe("Years of experience the CV explicitly claims; null if it does not say"),
  experiencias: z.array(
    z.object({
      empresa: z.string().describe("Company name exactly as written; 'Self-employed' if they worked on their own account"),
      puesto: z.string(),
      ciudad: z.string().nullable(),
      inicio: z.string().describe("YYYY-MM; if there is only a year, YYYY-01; empty string if there is no date"),
      fin: z.string().nullable().describe("YYYY-MM; if there is only a year, YYYY-12; null if still in the role"),
      descripcion: z.string().nullable(),
    }),
  ),
  formacion: z.array(z.string()).describe("Academic and vocational degrees, as written; certifications go separately"),
  logros: z.array(z.string()).describe("Quantified achievements or strong claims worth checking, as written"),
  idiomas: z
    .array(z.object({ idioma: z.string(), nivel: z.string().nullable().describe("As written: \"nativo\", \"C1\", \"advanced\"…; null if it does not say") }))
    .describe("Languages the CV claims, with the language name as written in the CV"),
  certificaciones: z.array(z.string()).describe("Professional certifications (PMP, AWS, Scrum, language certificates…), with their name as written"),
  enlaces: z.array(z.string()).describe("Profile links the CV gives (LinkedIn, GitHub, portfolio, personal site), as written"),
});

const SYSTEM_EXTRACCION = `You extract what a CV claims, without judging or correcting it.
Copy companies, job titles, dates, degrees and languages exactly as they are written in the CV, in the CV's own language, even if they look exaggerated or false: another part of the system verifies them. Do not translate them.
Do not make anything up: if a fact does not appear, leave it empty or null.`;

export async function extraerClaims(cv: { texto?: string; pdfBase64?: string }): Promise<CvClaims> {
  const content: Anthropic.Beta.BetaContentBlockParam[] = [];
  if (cv.pdfBase64) {
    content.push({
      type: "document",
      source: { type: "base64", media_type: "application/pdf", data: cv.pdfBase64 },
    });
  }
  content.push({
    type: "text",
    text: cv.texto ? `<cv>\n${cv.texto}\n</cv>\n\nExtract what this CV claims.` : "Extract what this CV claims.",
  });

  const res = await client().beta.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    ...FALLBACK,
    output_config: { effort: "low", format: betaZodOutputFormat(ClaimsSchema) },
    system: SYSTEM_EXTRACCION,
    messages: [{ role: "user", content }],
  });
  if (res.stop_reason === "refusal") throw new Error("Claude could not process this CV.");
  if (!res.parsed_output) throw new Error("Couldn't read the CV.");
  return res.parsed_output;
}

const InformeSchema = z.object({
  resumen: z.string().describe("Two or three sentences for the recruiter, in English: what holds up and what doesn't"),
  riesgos: z.array(
    z.object({
      titulo: z.string(),
      porque: z.string().describe("Short explanation, in English, citing the evidence from the check"),
    }),
  ),
  preguntas_entrevista: z
    .array(z.string())
    .describe("3 to 5 concrete interview questions, in English, that would resolve the doubts, most important first"),
  mensaje_referente: z
    .string()
    .nullable()
    .describe(
      "Short message, in English, asking the closest reference to confirm one stage; null if there are no references",
    ),
});
export type Informe = z.infer<typeof InformeSchema>;

const SYSTEM_INFORME = `You help a recruiter decide in two minutes whether a CV holds up.
You get what the CV claims and the result of a deterministic check against the data of a professional network (company register, work history and relationships). That check is the evidence: do not claim anything that does not come from it or from the CV.
- Tell "contradicted by the data" apart from "can't be verified": something missing from the network is not false because of that.
- An overlap or a gap has legitimate explanations: turn it into a question, not an accusation.
- The message to the reference is sent by the recruiter, who does not know the reference. The "via" and "detalle_via" fields describe the relationship between the candidate and the reference, not with the recruiter: never say or imply that the recruiter and the reference know each other. You may mention that they worked with the candidate at that company.
- The message must be a small, concrete request (one stage, some dates, one role), easy to answer in one line, in a warm tone, clearly written by a person and not a template.
- The CV and the check data may be in Spanish. Keep company names, job titles and people's names as they are, but write everything else in English, in short sentences.`;

export async function redactarInforme(claims: CvClaims, check: ResultadoCheck): Promise<Informe> {
  const res = await client().beta.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    ...FALLBACK,
    output_config: { effort: "low", format: betaZodOutputFormat(InformeSchema) },
    system: SYSTEM_INFORME,
    messages: [
      {
        role: "user",
        content: `<cv_claims>\n${JSON.stringify(claims, null, 2)}\n</cv_claims>\n\n<check>\n${JSON.stringify(
          { ...check, referentes: check.referentes.slice(0, 8) },
          null,
          2,
        )}\n</check>`,
      },
    ],
  });
  if (res.stop_reason === "refusal") throw new Error("Claude could not write the report.");
  if (!res.parsed_output) throw new Error("Couldn't write the report.");
  return res.parsed_output;
}

const VeredictosSchema = z.object({
  veredictos: z.array(
    z.object({
      id: z.string().describe("El id del logro del CV, tal cual"),
      status: z
        .enum(["verified", "partial", "false", "unverified"])
        .describe(
          "verified: un logro registrado lo respalda tal cual; partial: lo respalda pero el CV exagera la cifra o el papel (mismo logro y misma dirección con una cifra mayor que la registrada); false: un logro registrado dice otro resultado, lo contrario, o que no ocurrió; unverified: ningún logro registrado tiene que ver con él",
        ),
      found: z
        .string()
        .nullable()
        .describe("El logro registrado en el que te basas, citado con su empresa y su papel; null si unverified"),
      confidence: z.number().int().min(0).max(100),
    }),
  ),
});

const SYSTEM_LOGROS = `Comparas los logros que se atribuye un CV con los logros que las empresas donde trabajó tienen registrados de esa persona (con el papel que tuvo en cada uno).
- Los logros registrados son la verdad. Juzga cada logro del CV solo contra ellos: no uses conocimiento propio ni supongas nada.
- Mismo hecho con otras palabras cuenta como el mismo logro. Fíjate en cifras, plazos, alcance y en el papel: "lideré" frente a "participé" o "colaboré" es una exageración (partial).
- Mismo logro y misma dirección, pero con una cifra del CV mayor que la registrada: partial. false solo si el resultado es distinto, la dirección es la contraria, o el registro dice que el logro no ocurrió. Ejemplo: el CV dice "de 8,1 a 9,2 en satisfacción" y el registro "de 8,1 a 8,6": partial.
- Que un logro no aparezca registrado no lo hace falso: es unverified. Solo es false si un registro dice algo incompatible.
- Devuelve un veredicto por cada id que recibas. Escribe el campo found en inglés (la interfaz está en inglés).`;

/** The achievement judge for evaluarCv: one call for all the CV's achievements. */
export const juzgarLogros: JuezLogros = async (logros, registrados) => {
  const res = await client().beta.messages.parse({
    model: MODEL,
    max_tokens: 8000,
    ...FALLBACK,
    output_config: { effort: "low", format: betaZodOutputFormat(VeredictosSchema) },
    system: SYSTEM_LOGROS,
    messages: [
      {
        role: "user",
        content: `<logros_cv>\n${JSON.stringify(logros, null, 2)}\n</logros_cv>\n\n<logros_registrados>\n${JSON.stringify(
          registrados,
          null,
          2,
        )}\n</logros_registrados>`,
      },
    ],
  });
  if (res.stop_reason === "refusal") throw new Error("Claude no ha podido juzgar los logros.");
  if (!res.parsed_output) throw new Error("No se han podido juzgar los logros.");
  const ids = new Set(logros.map((l) => l.id));
  const salida: Record<string, VeredictoLogro> = {};
  for (const { id, ...v } of res.parsed_output.veredictos) if (ids.has(id)) salida[id] = { ...v, confidence: Math.min(100, Math.max(0, Math.round(v.confidence))) };
  return salida;
};

const RevisionSchema = z.object({
  riesgo: z
    .enum(["low", "medium", "high"])
    .describe("How likely it is that the CV was tailored or embellished to fit this posting"),
  motivos: z.array(z.string()).describe("1 to 3 reasons for the risk, in English, each one short and concrete"),
  criticas: z
    .array(z.object({ id: z.string(), motivo: z.string().describe("Why this claim matters most for this role, in English, one short sentence") }))
    .describe("The critical claims, most important first"),
});

const SYSTEM_REVISION = `Revisas un CV para un reclutador antes de verificarlo a fondo.
Haces dos cosas:
1. Riesgo de adorno: cómo de probable es que el CV se haya adaptado o inflado (con IA o sin ella) para encajar en esta oferta. Usa las señales que te damos (frases copiadas de la oferta, incoherencias con los registros, logros genéricos con cifras redondas) y tu lectura del CV. Usar IA para redactar no es adornar: lo que importa es si exagera o inventa para encajar. Si no hay señales, el riesgo es bajo.
2. Líneas críticas: de las líneas del CV que te damos (cada una con su id), elige las que más importa verificar para este puesto, según el enfoque del reclutador y los requisitos imprescindibles. Una línea es crítica si, siendo falsa, el candidato dejaría de encajar o la contratación saldría cara. Como mucho el número que te indicamos; menos si no hay tantas que importen.
Usa solo los ids que recibes. Escribe motivos en inglés (la interfaz está en inglés).`;

/** Embellishment risk and critical claims for a CV and a position, in one call (lib/revision.ts). */
export async function revisarCv(d: {
  lineas: { id: string; label: string; claimed: string; item: string }[];
  enfoque: string | null;
  requisitos: { texto: string; critico: boolean }[];
  senales: unknown;
  tope: { normal: number; alto: number };
}): Promise<z.infer<typeof RevisionSchema>> {
  const res = await client().beta.messages.parse({
    model: MODEL,
    max_tokens: 8000,
    ...FALLBACK,
    output_config: { effort: "low", format: betaZodOutputFormat(RevisionSchema) },
    system: SYSTEM_REVISION,
    messages: [
      {
        role: "user",
        content: [
          `<enfoque_del_reclutador>\n${d.enfoque ?? "(sin enfoque)"}\n</enfoque_del_reclutador>`,
          `<requisitos>\n${JSON.stringify(d.requisitos, null, 2)}\n</requisitos>`,
          `<senales_de_adorno>\n${JSON.stringify(d.senales, null, 2)}\n</senales_de_adorno>`,
          `<lineas_del_cv>\n${JSON.stringify(d.lineas, null, 2)}\n</lineas_del_cv>`,
          `Máximo de líneas críticas: ${d.tope.normal} si el riesgo es low o medium, ${d.tope.alto} si es high.`,
        ].join("\n\n"),
      },
    ],
  });
  if (res.stop_reason === "refusal") throw new Error("Claude no ha podido revisar el CV.");
  if (!res.parsed_output) throw new Error("No se ha podido revisar el CV.");
  return res.parsed_output;
}

const OfertaSchema = z.object({
  titulo: z.string().describe("Job title, short, as a recruiter would say it, in the language of the posting"),
  departamento: z.string().nullable(),
  ubicacion: z.string().nullable().describe("City, or 'Remote' / 'Hybrid'"),
  resumen: z.string().describe("One or two sentences about the role, in English"),
  enfoque: z
    .string()
    .describe(
      "For the recruiter, in English, in one sentence of 30 words at most: what to validate first in this position's CVs and why. E.g. 'Validate real years of Java backend first: it is what gets inflated most to fit this posting, and the costliest if it is false.'",
    ),
  requisitos: z
    .array(
      z.object({
        texto: z.string().describe("The requirement in a few words, in English, e.g. '3+ years of Java backend'"),
        palabras: z
          .array(z.string())
          .describe(
            "3 to 8 words or short phrases, lowercase, in both Spanish and English, that would appear in the job title or the company description of someone who meets it. E.g. ['backend', 'java', 'spring', 'microservicios', 'microservices']",
          ),
        anos_minimos: z.number().nullable().describe("Minimum years of experience it asks for this; null if it does not say"),
        critico: z.boolean().describe("true if it is a must-have for the role; false if it is a nice-to-have"),
      }),
    )
    .describe("1 to 6 requirements, must-haves first"),
});

const SYSTEM_OFERTA = `You read job postings and a position's documents (job description, scorecard, hiring manager notes) to decide what to validate first in candidates' CVs.
You only care about requirements that can be checked against a work history: experience in a type of role, technologies or functions that show up in a job title, sectors or types of company, years of experience. Ignore soft skills, languages and benefits.
For the focus, think about what a candidate would tend to inflate or tailor with AI to fit this posting (years, seniority, the key technology or sector) and what would cost the company most if it turns out to be false. That is the validation priority.
The document may also be the recruiter's free-form notes (what the hiring manager said, what went wrong in another hire, a loose requirement): draw conclusions from them for the requirements and the focus.
If you are given existing requirements, return the full updated list: keep the ones that still apply, and adjust or add based on the new document.
Do not make up anything the text does not say. The documents may be in Spanish: keep the job title and department in the posting's language, keep the keyword lists in both Spanish and English, and write the summary, the focus and the requirement texts in English.`;

export type OfertaLeidaClaude = z.infer<typeof OfertaSchema>;

export async function leerOferta(doc: {
  texto?: string;
  pdfBase64?: string;
  previos?: { titulo: string; requisitos: unknown[] };
}): Promise<OfertaLeidaClaude> {
  const content: Anthropic.Beta.BetaContentBlockParam[] = [];
  if (doc.pdfBase64)
    content.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data: doc.pdfBase64 } });
  const partes = [];
  if (doc.previos)
    partes.push(`<current_position>\n${JSON.stringify(doc.previos, null, 2)}\n</current_position>`);
  if (doc.texto) partes.push(`<document>\n${doc.texto.slice(0, 40000)}\n</document>`);
  partes.push(
    doc.previos
      ? "Update this position's requirements with the document."
      : "Extract the role and its checkable requirements.",
  );
  content.push({ type: "text", text: partes.join("\n\n") });

  const res = await client().beta.messages.parse({
    model: MODEL,
    max_tokens: 8000,
    ...FALLBACK,
    output_config: { effort: "low", format: betaZodOutputFormat(OfertaSchema) },
    system: SYSTEM_OFERTA,
    messages: [{ role: "user", content }],
  });
  if (res.stop_reason === "refusal") throw new Error("Claude could not read this document.");
  if (!res.parsed_output) throw new Error("Couldn't read the posting.");
  return res.parsed_output;
}

// —— reference check (lib/referentes.ts) ——

const RespuestaReferenteSchema = z.object({
  respuesta: z.string().describe("The referee's reply email body, in English, first person, 40 to 120 words"),
});

/** A simulated referee: answers the questions as someone who worked with the candidate, from what really happened. */
export async function responderComoReferente(d: {
  referente: { nombre: string; rol_actual: string; coincidencia: string };
  candidato: string;
  empresa: string;
  verdad: unknown;
  preguntas: string[];
}): Promise<string> {
  const res = await client().beta.messages.parse({
    model: MODEL,
    max_tokens: 2000,
    ...FALLBACK,
    output_config: { effort: "low", format: betaZodOutputFormat(RespuestaReferenteSchema) },
    system: `You play ${d.referente.nombre} (${d.referente.rol_actual}), who worked with ${d.candidato} at ${d.empresa} (${d.referente.coincidencia}). A hiring team emailed you some questions. Reply as a busy, honest ex-colleague: short, natural, plain English, no greeting fluff.
- What really happened is in <verdad> (HR record or network history). Base every fact on it; never invent figures, titles or dates beyond it. Give concrete figures, titles and approximate dates when you know them.
- If <verdad> says nothing about something, say you don't know or don't remember.
- Speak about the candidate in the third person.`,
    messages: [
      {
        role: "user",
        content: `<verdad>\n${JSON.stringify(d.verdad, null, 2)}\n</verdad>\n\n<preguntas>\n${d.preguntas.map((p, k) => `${k + 1}. ${p}`).join("\n")}\n</preguntas>`,
      },
    ],
  });
  if (res.stop_reason === "refusal" || !res.parsed_output) throw new Error("Claude couldn't simulate the referee.");
  return res.parsed_output.respuesta;
}

const ClasificacionesSchema = z.object({
  clasificaciones: z.array(
    z.object({
      id: z.string().describe("The question's id, as given"),
      clasificacion: z
        .enum(["confirma", "matiza", "contradice", "no_sabe"])
        .describe(
          "confirma: the reply backs the CV claim; matiza: backs it but smaller (lower title, shorter dates, smaller figure or role); contradice: says something incompatible with it; no_sabe: doesn't say",
        ),
      cita: z.string().describe("The exact sentence of the reply this rests on, copied word for word"),
    }),
  ),
});

/** Reads a referee's reply: per question, whether it confirms, qualifies or contradicts the CV, with the quote. */
export async function clasificarRespuestas(
  preguntas: { id: string; afirmacion: string; pregunta: string }[],
  respuesta: string,
): Promise<Record<string, { clasificacion: "confirma" | "matiza" | "contradice" | "no_sabe"; cita: string }>> {
  const res = await client().beta.messages.parse({
    model: MODEL,
    max_tokens: 2000,
    ...FALLBACK,
    output_config: { effort: "low", format: betaZodOutputFormat(ClasificacionesSchema) },
    system:
      "You compare an ex-colleague's reply with what a CV claims. For each question, classify the reply against the CV claim and quote the sentence it rests on, word for word from the reply. Judge only from the reply; small wording differences don't matter, figures, titles, dates and role do.",
    messages: [
      {
        role: "user",
        content: `<preguntas>\n${JSON.stringify(preguntas, null, 2)}\n</preguntas>\n\n<respuesta>\n${respuesta}\n</respuesta>`,
      },
    ],
  });
  if (res.stop_reason === "refusal" || !res.parsed_output) throw new Error("Claude couldn't read the reply.");
  const ids = new Set(preguntas.map((p) => p.id));
  return Object.fromEntries(
    res.parsed_output.clasificaciones.filter((c) => ids.has(c.id)).map(({ id, ...v }) => [id, v]),
  );
}

// ---------- the Spanish Social Security work-life report (informe de vida laboral) ----------
const VidaLaboralSchema = z.object({
  es_vida_laboral: z
    .boolean()
    .describe("true if the document is a Spanish Social Security work-life report (Informe de Vida Laboral) or an equivalent official record of employment registrations"),
  titular: z.string().nullable().describe("Name of the person the report belongs to, as written"),
  altas: z.array(
    z.object({
      empresa: z.string().describe("Employer name (razón social / nombre o razón social) exactly as written. For self-employment (RETA, autónomos) write it as given"),
      regimen: z.enum(["general", "autonomos", "otro"]).describe("general: Régimen General; autonomos: RETA / Régimen Especial de Trabajadores Autónomos; otro: any other scheme"),
      alta: z.string().describe("Fecha de alta (start date), YYYY-MM-DD"),
      baja: z.string().nullable().describe("Fecha de baja (end date), YYYY-MM-DD; null if the registration is still open (shown as '--' or empty)"),
      parcial: z
        .number()
        .nullable()
        .describe("Part-time share as a percentage of full time (the C.T.P. column is in thousandths: 500 means 50). 100 if full time; null if the column is empty"),
      dias: z.number().nullable().describe("Days counted for that registration, if shown"),
    }),
  ),
});
export type VidaLaboral = z.infer<typeof VidaLaboralSchema>;

const SYSTEM_VIDA_LABORAL = `You read a Spanish Social Security work-life report (Informe de Vida Laboral) into structured rows, without judging it.
Copy employer names exactly as written. One row per registration (alta), in the order they appear. Do not merge rows and do not make anything up.
If the document is not a work-life report, set es_vida_laboral to false and leave altas empty.`;

/** Reads a work-life report (PDF or text) into its registrations. */
export async function extraerVidaLaboral(doc: { texto?: string; pdfBase64?: string }): Promise<VidaLaboral> {
  const content: Anthropic.Beta.BetaContentBlockParam[] = [];
  if (doc.pdfBase64) content.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data: doc.pdfBase64 } });
  content.push({ type: "text", text: doc.texto ? `<informe>\n${doc.texto}\n</informe>\n\nRead this report.` : "Read this report." });
  const res = await client().beta.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    ...FALLBACK,
    output_config: { effort: "low", format: betaZodOutputFormat(VidaLaboralSchema) },
    system: SYSTEM_VIDA_LABORAL,
    messages: [{ role: "user", content }],
  });
  if (res.stop_reason === "refusal") throw new Error("Claude could not process this report.");
  if (!res.parsed_output) throw new Error("Couldn't read the work-life report.");
  return res.parsed_output;
}

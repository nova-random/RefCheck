// The two Claude calls: read the CV into claims, then write the recruiter's summary.
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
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

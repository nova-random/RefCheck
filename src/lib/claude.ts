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
  nombre: z.string().describe("Nombre completo tal y como aparece en el CV"),
  titular: z.string().nullable().describe("Titular o puesto actual que se atribuye"),
  ciudad: z.string().nullable(),
  anos_experiencia_declarados: z
    .number()
    .nullable()
    .describe("Años de experiencia que el CV afirma explícitamente; null si no lo dice"),
  experiencias: z.array(
    z.object({
      empresa: z.string().describe("Nombre de la empresa tal cual; 'Autónomo/a' si trabaja por cuenta propia"),
      puesto: z.string(),
      ciudad: z.string().nullable(),
      inicio: z.string().describe("YYYY-MM; si solo hay año, YYYY-01; cadena vacía si no hay fecha"),
      fin: z.string().nullable().describe("YYYY-MM; si solo hay año, YYYY-12; null si sigue en el puesto"),
      descripcion: z.string().nullable(),
    }),
  ),
  formacion: z.array(z.string()),
  logros: z.array(z.string()).describe("Logros cuantificados o afirmaciones fuertes que convendría comprobar"),
});

const SYSTEM_EXTRACCION = `Extraes lo que afirma un CV, sin juzgarlo ni corregirlo.
Copia empresas, puestos y fechas tal y como están escritos, aunque parezcan exagerados o falsos: otra parte del sistema los verifica.
No inventes nada: si un dato no aparece, déjalo vacío o null.`;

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
    text: cv.texto ? `<cv>\n${cv.texto}\n</cv>\n\nExtrae lo que afirma este CV.` : "Extrae lo que afirma este CV.",
  });

  const res = await client().beta.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    ...FALLBACK,
    output_config: { effort: "low", format: betaZodOutputFormat(ClaimsSchema) },
    system: SYSTEM_EXTRACCION,
    messages: [{ role: "user", content }],
  });
  if (res.stop_reason === "refusal") throw new Error("Claude no ha podido procesar este CV.");
  if (!res.parsed_output) throw new Error("No se ha podido leer el CV.");
  return res.parsed_output;
}

const InformeSchema = z.object({
  resumen: z.string().describe("Dos o tres frases para el reclutador: qué se sostiene y qué no"),
  riesgos: z.array(
    z.object({
      titulo: z.string(),
      porque: z.string().describe("Explicación breve que cita la evidencia del chequeo"),
    }),
  ),
  preguntas_entrevista: z
    .array(z.string())
    .describe("De 3 a 5 preguntas concretas que resolverían las dudas, empezando por la más importante"),
  mensaje_referente: z
    .string()
    .nullable()
    .describe(
      "Mensaje corto para pedir a la persona de referencia más cercana que confirme una etapa; null si no hay referentes",
    ),
});
export type Informe = z.infer<typeof InformeSchema>;

const SYSTEM_INFORME = `Ayudas a un reclutador a decidir en dos minutos si un CV se sostiene.
Recibes lo que afirma el CV y el resultado de un chequeo determinista contra los datos de una red profesional (registro de empresas, historial laboral y relaciones). Ese chequeo es la evidencia: no afirmes nada que no salga de él ni del CV.
- Distingue "contradicho por los datos" de "no se puede verificar": que algo no esté en la red no lo convierte en falso.
- Un solapamiento o un hueco tiene explicaciones legítimas: conviértelo en pregunta, no en acusación.
- El mensaje al referente lo envía el reclutador, que no conoce al referente. Los campos "via" y "detalle_via" describen la relación entre el candidato y el referente, no con el reclutador: nunca digas ni insinúes que el reclutador y el referente se conocen. Puedes mencionar que coincidió con el candidato en esa empresa.
- El mensaje debe ser una petición pequeña y concreta (una etapa, unas fechas, un puesto), fácil de contestar en una línea, en tono cercano, que se note que lo escribe una persona y no una plantilla.
- Escribe en español, frases cortas.`;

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
        content: `<cv_afirma>\n${JSON.stringify(claims, null, 2)}\n</cv_afirma>\n\n<chequeo>\n${JSON.stringify(
          { ...check, referentes: check.referentes.slice(0, 8) },
          null,
          2,
        )}\n</chequeo>`,
      },
    ],
  });
  if (res.stop_reason === "refusal") throw new Error("Claude no ha podido redactar el informe.");
  if (!res.parsed_output) throw new Error("No se ha podido redactar el informe.");
  return res.parsed_output;
}

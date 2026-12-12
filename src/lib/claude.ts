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
- Devuelve un veredicto por cada id que recibas. Escribe en español.`;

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

const OfertaSchema = z.object({
  titulo: z.string().describe("Nombre del puesto, corto, como lo diría un reclutador"),
  departamento: z.string().nullable(),
  ubicacion: z.string().nullable().describe("Ciudad, o 'Remoto' / 'Híbrido'"),
  resumen: z.string().describe("Una o dos frases sobre el puesto"),
  enfoque: z
    .string()
    .describe(
      "Para el reclutador, en una frase de 30 palabras como máximo: qué validar primero en los CV de esta posición y por qué. Ej.: 'Valida primero los años reales de backend en Java: es lo que más se infla para encajar en esta oferta y lo más caro si es falso.'",
    ),
  requisitos: z
    .array(
      z.object({
        texto: z.string().describe("El requisito en pocas palabras, p. ej. '3+ años de backend en Java'"),
        palabras: z
          .array(z.string())
          .describe(
            "De 3 a 8 palabras o frases cortas, en minúsculas y en español e inglés, que aparecerían en el título de un puesto o en la descripción de una empresa de alguien que lo cumple. Ej.: ['backend', 'java', 'spring', 'microservicios']",
          ),
        anos_minimos: z.number().nullable().describe("Años mínimos de experiencia que pide para esto; null si no lo dice"),
        critico: z.boolean().describe("true si es imprescindible para el puesto; false si es un plus"),
      }),
    )
    .describe("De 1 a 6 requisitos, los imprescindibles primero"),
});

const SYSTEM_OFERTA = `Lees ofertas de empleo y documentos de una posición (descripción del puesto, scorecard, notas del hiring manager) para decidir qué hay que validar antes en los CV de los candidatos.
Solo te interesan los requisitos que se pueden comprobar con la trayectoria profesional: experiencia en un tipo de puesto, tecnologías o funciones que aparecen en el nombre de un puesto, sectores o tipos de empresa, años de experiencia. Ignora las habilidades blandas, los idiomas y los beneficios.
En el enfoque, piensa en lo que un candidato tendería a inflar o adaptar con IA para encajar en esta oferta (años, seniority, la tecnología o el sector clave) y en lo que más le costaría a la empresa si resulta falso. Esa es la prioridad de la validación.
El documento también pueden ser notas libres del recruiter (lo que dijo el hiring manager, qué falló en otra contratación, un requisito suelto): saca conclusiones de ellas para los requisitos y el enfoque.
Si te dan requisitos previos, devuelve la lista completa actualizada: conserva los que siguen valiendo y ajusta o añade según el documento nuevo.
No inventes nada que el texto no diga. Escribe en español.`;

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
    partes.push(`<posicion_actual>\n${JSON.stringify(doc.previos, null, 2)}\n</posicion_actual>`);
  if (doc.texto) partes.push(`<documento>\n${doc.texto.slice(0, 40000)}\n</documento>`);
  partes.push(
    doc.previos
      ? "Actualiza los requisitos de esta posición con el documento."
      : "Saca el puesto y sus requisitos comprobables.",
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
  if (res.stop_reason === "refusal") throw new Error("Claude no ha podido leer este documento.");
  if (!res.parsed_output) throw new Error("No se ha podido leer la oferta.");
  return res.parsed_output;
}

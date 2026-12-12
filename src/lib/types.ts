// Shapes shared by the check engine, the API routes and the UI.

/** One job stage as the CV states it (after extraction). Dates are YYYY-MM. */
export interface ClaimedStage {
  empresa: string;
  puesto: string;
  ciudad: string | null;
  inicio: string; // YYYY-MM, "" if the CV gives none
  fin: string | null; // YYYY-MM, null if current
  descripcion: string | null;
}

/** Everything we verify, as extracted from the CV. */
export interface CvClaims {
  nombre: string;
  titular: string | null;
  ciudad: string | null;
  anos_experiencia_declarados: number | null;
  experiencias: ClaimedStage[];
  formacion: string[];
  logros: string[];
  /** Languages as the CV states them. Older stored CVs may not have it. */
  idiomas?: { idioma: string; nivel: string | null }[];
  /** Certifications as the CV names them. Older stored CVs may not have it. */
  certificaciones?: string[];
  /** Profile links the CV gives (LinkedIn, GitHub, personal site). Older stored CVs may not have it. */
  enlaces?: string[];
}

export type Nivel = "ok" | "info" | "aviso" | "alerta";

export type Codigo =
  | "EMPRESA_VERIFICADA"
  | "EMPRESA_NO_ENCONTRADA"
  | "ETAPA_CONFIRMADA"
  | "ETAPA_NO_EN_HISTORIAL"
  | "TITULO_INFLADO"
  | "FECHAS_DISTINTAS"
  | "SIGUE_ACTUAL_FALSO"
  | "SOLAPAMIENTO"
  | "FECHAS_IMPOSIBLES"
  | "HUECO"
  | "ANOS_INFLADOS"
  | "SALTO_SENIORITY"
  | "ETAPA_OMITIDA"
  | "SIN_FECHAS";

export interface Hallazgo {
  codigo: Codigo;
  nivel: Nivel;
  titulo: string;
  detalle: string;
  /** Index into claims.experiencias, when the finding is about one stage. */
  etapa: number | null;
  /** Rows of the dataset that back this finding, e.g. "historial R001#2". */
  evidencia: string[];
}

export interface Referente {
  persona_id: string;
  nombre: string;
  rol_actual: string;
  empresa: string;
  coincidencia: string; // e.g. "2019-03 – 2021-06"
  /** How the candidate can reach this person, warmest first. */
  via: "directa" | "dos_saltos" | "sin_camino";
  detalle_via: string;
  etapa: number;
}

export interface EtapaResultado {
  etapa: number;
  empresa_id: string | null;
  empresa_registro: string | null;
  estado: "confirmada" | "corroborable" | "no_verificable" | "contradicha";
  referentes: number;
}

export interface Candidato {
  persona_id: string;
  nombre: string;
  rol_actual: string;
  metodo: string; // how we matched the CV to a dataset person
}

export interface ResultadoCheck {
  candidato: Candidato | null;
  puntuacion: number;
  veredicto: "Consistente" | "Revisar" | "Alto riesgo";
  hallazgos: Hallazgo[];
  etapas: EtapaResultado[];
  referentes: Referente[];
  /** The original rule engine's score and verdict, once `puntuacion` and `veredicto` come from the full profile. */
  motor?: { puntuacion: number; veredicto: "Consistente" | "Revisar" | "Alto riesgo" };
  /** Claim counts from the full profile: records, verification agent and referees (resultado-combinado.ts). */
  combinado?: import("./resultado-combinado").Combinado;
}

/** Lies injected into a demo CV, used to show (and measure) what the check catches. */
export interface MentiraInyectada {
  tipo: "titulo_inflado" | "fechas_estiradas" | "empresa_inventada" | "anos_inflados";
  descripcion: string;
  etapa: number | null;
  /** Any of these finding codes counts as catching the lie. */
  detectadaPor: Codigo[];
}

/** What we can say about a candidate's education, certifications, languages and public footprint. */
export interface Antecedentes {
  /** Highest degree the CV claims, against what employers have on record. */
  estudios: { titulo: string; estado: "acreditado" | "declarado" | "no_coincide"; detalle: string } | null;
  /** Each certification against its issuer's public register (simulated). */
  certificaciones: { nombre: string; emisor: string; estado: "vigente" | "caducada" | "no_encontrada" | "sin_comprobar"; detalle: string }[];
  /** Each language, against what past employers' reviews say. */
  idiomas: { idioma: string; nivel: string | null; estado: "declarado" | "en_duda"; detalle: string | null }[];
  /** Things anyone could find: articles, public tenders, talks, professional registers (simulated). */
  publico: { tipo: "articulo" | "concurso" | "charla" | "registro"; titulo: string; fuente: string; anio: number; empresa: string | null }[];
}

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
}

/** Lies injected into a demo CV, used to show (and measure) what the check catches. */
export interface MentiraInyectada {
  tipo: "titulo_inflado" | "fechas_estiradas" | "empresa_inventada" | "anos_inflados";
  descripcion: string;
  etapa: number | null;
  /** Any of these finding codes counts as catching the lie. */
  detectadaPor: Codigo[];
}

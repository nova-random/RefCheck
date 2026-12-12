// What every ATS connector gives the app. A connector calls the real API when its key is set in
// .env.local; otherwise it answers with a simulated response shaped exactly like the real one.
import type { Posicion } from "../positions";
import type { Aspirante } from "./simulation";

/** One applicant, normalised from the ATS response. */
export interface Inscrito {
  externalId: string;
  nombre: string;
  email: string | null;
  titular: string | null;
  ciudad: string | null;
  /** Stage in the ATS pipeline, in the ATS's own words. */
  fase: string | null;
  aplicado: string | null;
  /** Where to get the CV: a file the ATS serves, or (simulated) the network person behind it. */
  cv:
    | { url: string; nombre: string | null }
    | { base64: string; nombre: string | null }
    | { personaId: string; mentiras: boolean }
    | null;
}

export interface Peticion {
  metodo: "GET" | "POST";
  url: string;
  /** Auth scheme as the docs describe it, never the key itself. */
  auth: string;
}

export interface Conector {
  id: string;
  nombre: string;
  /** Who can get access: any customer with an API key, or only approved partners. */
  acceso: "clave" | "partner";
  /** Env vars that switch the connector to the real API. */
  variables: string[];
  docs: string;
  /** Short note for the UI on how a customer gets access. */
  comoConectar: string;
  /** The request this connector makes for a position (shown in the UI and used for real calls). */
  peticion(pos: Posicion): Peticion;
  /** Simulated raw response, same shape as the real API's, built from network people. */
  simular(pos: Posicion, aspirantes: Aspirante[]): unknown;
  /** The applicant id this connector's simulation gives a network person, in the ATS's own id format. */
  idSimulado(a: Aspirante): string;
  /** Raw response (real or simulated) to applicants. */
  normalizar(bruto: unknown): Inscrito[];
  /** Headers to download a CV file, when the file URL needs the key too. Server side only. */
  cabecerasCv?(env: Record<string, string>): Record<string, string>;
  /** Real call. Only runs when every variable is set. */
  real?(pos: Posicion, env: Record<string, string>): Promise<unknown>;
}

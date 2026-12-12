// The company using Fast check and the platforms it works with (ATS and job boards), in store/company.json.
// Platforms it doesn't use are shown disabled. Importing postings from a platform adds it.
import { guardarJson, leerJson } from "./kv";

export interface Empresa {
  nombre: string;
  /** Connector or job-board ids, e.g. "greenhouse", "linkedin". */
  plataformas: string[];
}

// The demo company: Greenhouse as ATS (as in the pitch), publishing on LinkedIn and InfoJobs.
const INICIAL: Empresa = { nombre: "Derporis", plataformas: ["greenhouse", "linkedin", "infojobs"] };

const guardar = (e: Empresa) => guardarJson("company", e);

let cola: Promise<unknown> = Promise.resolve();
function enCola<T>(fn: () => Promise<T>): Promise<T> {
  const t = cola.then(fn);
  cola = t.catch(() => undefined);
  return t;
}

async function leer(): Promise<Empresa> {
  const e = await leerJson<Empresa>("company");
  if (e) return e;
  await guardar(INICIAL);
  return structuredClone(INICIAL);
}

export function empresa(): Promise<Empresa> {
  return enCola(leer);
}

export function anadirPlataformas(ids: string[]): Promise<Empresa> {
  return enCola(async () => {
    const e = await leer();
    const nuevas = ids.filter((id) => !e.plataformas.includes(id));
    if (nuevas.length) {
      e.plataformas.push(...nuevas);
      await guardar(e);
    }
    return e;
  });
}

/** Back to the demo platforms. With accounts, the company keeps the name it signed up with. */
export function restablecerEmpresa(): Promise<Empresa> {
  return enCola(async () => {
    const e = { ...structuredClone(INICIAL), nombre: (await leerJson<Empresa>("company"))?.nombre ?? INICIAL.nombre };
    await guardar(e);
    return e;
  });
}

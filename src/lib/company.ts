// The company using Fast check and the platforms it works with (ATS and job boards), in store/company.json.
// Platforms it doesn't use are shown disabled. Importing postings from a platform adds it.
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

export interface Empresa {
  nombre: string;
  /** Connector or job-board ids, e.g. "greenhouse", "linkedin". */
  plataformas: string[];
}

// The demo company: Greenhouse as ATS (as in the pitch), publishing on LinkedIn and InfoJobs.
const INICIAL: Empresa = { nombre: "Derporis", plataformas: ["greenhouse", "linkedin", "infojobs"] };

const FICHERO = path.join(process.cwd(), "store", "company.json");

async function guardar(e: Empresa) {
  await mkdir(path.dirname(FICHERO), { recursive: true });
  const tmp = `${FICHERO}.${process.pid}.tmp`;
  await writeFile(tmp, `${JSON.stringify(e, null, 2)}\n`);
  await rename(tmp, FICHERO);
}

let cola: Promise<unknown> = Promise.resolve();
function enCola<T>(fn: () => Promise<T>): Promise<T> {
  const t = cola.then(fn);
  cola = t.catch(() => undefined);
  return t;
}

async function leer(): Promise<Empresa> {
  try {
    return JSON.parse(await readFile(FICHERO, "utf8")) as Empresa;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
    await guardar(INICIAL);
    return structuredClone(INICIAL);
  }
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

export function restablecerEmpresa(): Promise<Empresa> {
  return enCola(async () => {
    await guardar(INICIAL);
    return structuredClone(INICIAL);
  });
}

// Storage without a database: positions and candidates live in almacen/posiciones.json, in the project.
// Created from the example positions the first time. Writes go through one queue per process, so two
// requests never interleave a read-modify-write.
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Posicion } from "./posiciones";
import { posicionesEjemplo } from "./semilla";

const CARPETA = path.join(process.cwd(), "almacen");
const FICHERO = path.join(CARPETA, "posiciones.json");

async function leer(): Promise<Posicion[]> {
  try {
    return JSON.parse(await readFile(FICHERO, "utf8")) as Posicion[];
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
    const inicial = posicionesEjemplo();
    await guardar(inicial);
    return inicial;
  }
}

async function guardar(posiciones: Posicion[]) {
  await mkdir(CARPETA, { recursive: true });
  const tmp = `${FICHERO}.${process.pid}.tmp`;
  await writeFile(tmp, `${JSON.stringify(posiciones, null, 2)}\n`);
  await rename(tmp, FICHERO); // atomic: a crash never leaves half a file
}

let cola: Promise<unknown> = Promise.resolve();

/** Runs `fn` on the current positions and saves what it leaves in the array. */
export function modificar<T>(fn: (posiciones: Posicion[]) => T | Promise<T>): Promise<T> {
  const tarea = cola.then(async () => {
    const posiciones = await leer();
    const r = await fn(posiciones);
    await guardar(posiciones);
    return r;
  });
  cola = tarea.catch(() => undefined);
  return tarea;
}

export async function listar(): Promise<Posicion[]> {
  await cola;
  return leer();
}

export async function obtener(id: string): Promise<Posicion | null> {
  return (await listar()).find((p) => p.id === id) ?? null;
}

/** Puts the example positions back. */
export function restablecer() {
  return modificar((ps) => {
    ps.splice(0, ps.length, ...posicionesEjemplo());
    return ps.length;
  });
}

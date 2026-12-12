// Storage without a database: positions and candidates are one JSON document (see kv.ts for where it
// lives: store/positions.json locally, Redis on Vercel). Created from the example positions the first
// time. Writes go through one queue per process, so two requests never interleave a read-modify-write.
import { guardarJson, leerJson } from "./kv";
import { combinarEjemplos } from "./perfil-verificado";
import type { Posicion } from "./positions";
import { posicionesEjemplo } from "./seed";

async function leer(): Promise<Posicion[]> {
  const ps = await leerJson<Posicion[]>("positions");
  if (ps) return ps;
  const inicial = await combinarEjemplos(posicionesEjemplo());
  await guardar(inicial);
  return inicial;
}

const guardar = (posiciones: Posicion[]) => guardarJson("positions", posiciones);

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
  return modificar(async (ps) => {
    ps.splice(0, ps.length, ...(await combinarEjemplos(posicionesEjemplo())));
    return ps.length;
  });
}

// Who is signed in, at the foot of the menu, with a way out. Without accounts configured, the demo recruiter.
import { connection } from "next/server";
import { hayCuentas, quienSoy } from "@/lib/auth";
import { SignOut } from "./SignOut";

const iniciales = (n: string) =>
  n
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

function Persona({ nombre, linea }: { nombre: string; linea: string }) {
  return (
    <>
      <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-50 text-[13px] font-semibold text-blue-800">
        {iniciales(nombre)}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-semibold">{nombre}</span>
        <span className="truncate text-xs text-zinc-500">{linea}</span>
      </span>
    </>
  );
}

export async function Account() {
  if (!hayCuentas) return <Persona nombre="Pablo R." linea="Talent acquisition · Derporis" />;
  await connection(); // who it is depends on this request's cookies (and the token's expiry time)
  const yo = await quienSoy();
  if (!yo) return null;
  return (
    <>
      <Persona nombre={yo.nombre} linea={yo.empresa} />
      <SignOut />
    </>
  );
}

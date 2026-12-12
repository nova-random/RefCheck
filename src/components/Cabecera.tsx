"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/", texto: "Posiciones", activa: (p: string) => p === "/" || p.startsWith("/posiciones") || p.startsWith("/importar") },
  { href: "/comprobar", texto: "Comprobar un CV", activa: (p: string) => p.startsWith("/comprobar") },
];

export function Pestanas() {
  const ruta = usePathname();
  return (
    <>
      {TABS.map((t) => {
        const activa = t.activa(ruta);
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={activa ? "page" : undefined}
            className={`inline-flex min-h-11 items-center rounded-lg px-3 text-sm ${
              activa ? "bg-stone-100 font-semibold text-zinc-900" : "font-medium text-zinc-600 hover:text-zinc-900"
            }`}
          >
            {t.texto}
          </Link>
        );
      })}
    </>
  );
}

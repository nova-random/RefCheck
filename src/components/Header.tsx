"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/", texto: "Posiciones", activa: (p: string) => p === "/" || p.startsWith("/positions") || p.startsWith("/import") },
  { href: "/check", texto: "Comprobar un CV", activa: (p: string) => p.startsWith("/check") },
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
            className={`-mb-px inline-flex min-h-11 items-center border-b-2 text-sm transition-colors duration-[120ms] ${
              activa ? "border-ink font-semibold text-ink" : "border-transparent font-medium text-muted hover:text-ink"
            }`}
          >
            {t.texto}
          </Link>
        );
      })}
    </>
  );
}

"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Rol } from "@/lib/auth";

const TABS = [
  { rol: "recruiter", href: "/", texto: "Positions", activa: (p: string) => p === "/" || p.startsWith("/positions") || p.startsWith("/import") },
  { rol: "recruiter", href: "/check", texto: "Check a CV", activa: (p: string) => p.startsWith("/check") },
  { rol: "empresa", href: "/validations", texto: "My validations", activa: (p: string) => p.startsWith("/validations") },
];

export function Pestanas({ rol = "recruiter" }: { rol?: Rol }) {
  const ruta = usePathname();
  return (
    <>
      {TABS.filter((t) => t.rol === rol).map((t) => {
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

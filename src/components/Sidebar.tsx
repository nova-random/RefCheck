"use client";
// The app's main menu, on the left. Each kind of user sees its own part: recruiters their jobs and
// candidates, companies the validations they give about people who worked there. Candidates (/me) and
// witnesses (/witness) have pages of their own, without the menu.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useState, type ReactNode } from "react";
import type { Rol } from "@/lib/auth";

interface Entrada {
  href: string;
  texto: string;
  icono: ReactNode;
  activa: (ruta: string) => boolean;
}

const trazo = { fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const Icono = ({ children }: { children: ReactNode }) => (
  <svg aria-hidden width="18" height="18" viewBox="0 0 20 20" {...trazo}>
    {children}
  </svg>
);

const SECCIONES: { titulo: string; rol: Rol; entradas: Entrada[] }[] = [
  {
    titulo: "Hiring",
    rol: "recruiter",
    entradas: [
      {
        href: "/",
        texto: "Home",
        activa: (r) => r === "/",
        icono: (
          <Icono>
            <path d="M3 9.5 10 4l7 5.5V16a1 1 0 0 1-1 1h-3.5v-4.5h-5V17H4a1 1 0 0 1-1-1z" />
          </Icono>
        ),
      },
      {
        href: "/positions",
        texto: "Jobs",
        activa: (r) => r.startsWith("/positions") || r.startsWith("/import"),
        icono: (
          <Icono>
            <rect x="3" y="6" width="14" height="10.5" rx="1.5" />
            <path d="M7.5 6V4.5a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1V6M3 10.5h14" />
          </Icono>
        ),
      },
      {
        href: "/candidates",
        texto: "Candidates",
        activa: (r) => r.startsWith("/candidates"),
        icono: (
          <Icono>
            <circle cx="8" cy="7" r="2.8" />
            <path d="M3 16.5c.6-2.8 2.6-4.3 5-4.3s4.4 1.5 5 4.3M13 4.5a2.6 2.6 0 0 1 0 5M15 12.6c1 .7 1.7 2 2 3.9" />
          </Icono>
        ),
      },
      {
        href: "/check",
        texto: "Check a CV",
        activa: (r) => r.startsWith("/check"),
        icono: (
          <Icono>
            <path d="M5.5 2.5h6l3.5 3.5v11a.5.5 0 0 1-.5.5h-9a.5.5 0 0 1-.5-.5v-14a.5.5 0 0 1 .5-.5z" />
            <path d="M11 2.5V6.5h4M7.5 12l1.8 1.8L13 10" />
          </Icono>
        ),
      },
      {
        href: "/connect",
        texto: "Connect Claude",
        activa: (r) => r.startsWith("/connect"),
        icono: (
          <Icono>
            <path d="M7 3v3.5M13 3v3.5M5 6.5h10v3a5 5 0 0 1-10 0zM10 14.5V17" />
          </Icono>
        ),
      },
    ],
  },
  {
    titulo: "Validations",
    rol: "empresa",
    entradas: [
      {
        href: "/validations",
        texto: "My validations",
        activa: (r) => r.startsWith("/validations"),
        icono: (
          <Icono>
            <path d="M10 2.5 16 5v4.5c0 3.8-2.6 6.6-6 8-3.4-1.4-6-4.2-6-8V5z" />
            <path d="m7.3 10 1.9 1.9L13 8.2" />
          </Icono>
        ),
      },
    ],
  },
];

/** The signed-in user's sections. */
export function Menu({ rol }: { rol: Rol }) {
  const ruta = usePathname();
  return (
    <nav aria-label="Main" className="flex flex-col gap-6">
      {SECCIONES.filter((s) => s.rol === rol).map((s) => (
        <div key={s.titulo} className="flex flex-col gap-1">
          <p className="px-3 pb-1 text-[12px] font-semibold text-muted">{s.titulo}</p>
          {s.entradas.map((e) => {
            const activa = e.activa(ruta);
            return (
              <Link
                key={e.href}
                href={e.href}
                aria-current={activa ? "page" : undefined}
                className={`flex min-h-10 items-center gap-3 rounded-panel px-3 text-sm focus-visible:outline-2 focus-visible:outline-accent ${
                  activa ? "bg-none-tint font-semibold text-ink" : "font-medium text-muted hover:bg-none-tint hover:text-ink"
                }`}
              >
                <span className={activa ? "text-ink" : "text-muted"}>{e.icono}</span>
                {e.texto}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

/** Pages with a layout of their own: sign-in, the candidate's area and the witness conversation. */
function sinMenu(ruta: string) {
  return ["/login", "/me", "/witness"].some((b) => ruta === b || ruta.startsWith(`${b}/`));
}

const Marca = () => (
  <Link href="/" className="px-3 text-[17px] font-bold tracking-[-0.02em]">
    Fast check
  </Link>
);

/** The menu on the left, from md up. */
function BarraLateral({ menu, cuenta }: { menu: ReactNode; cuenta: ReactNode }) {
  if (sinMenu(usePathname())) return null;
  return (
    <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col gap-8 border-r border-rule bg-surface px-3 py-5 md:flex">
      <Marca />
      {menu}
      <div className="mt-auto flex items-center gap-2.5 border-t border-rule px-1 pt-4">{cuenta}</div>
    </aside>
  );
}

/** Below md: a top bar whose button opens the menu as a drawer. */
function BarraMovil({ menu, cuenta }: { menu: ReactNode; cuenta: ReactNode }) {
  const ruta = usePathname();
  const [abierto, setAbierto] = useState(false);

  useEffect(() => {
    if (!abierto) return;
    const cerrar = (e: KeyboardEvent) => e.key === "Escape" && setAbierto(false);
    window.addEventListener("keydown", cerrar);
    return () => window.removeEventListener("keydown", cerrar);
  }, [abierto]);

  if (sinMenu(ruta)) return null;
  return (
    <>
      <header className="sticky top-0 z-20 flex min-h-14 items-center justify-between border-b border-rule bg-surface px-3 md:hidden">
        <Marca />
        <button
          type="button"
          onClick={() => setAbierto(true)}
          aria-expanded={abierto}
          aria-controls="menu-movil"
          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-panel text-ink hover:bg-none-tint"
        >
          <span className="sr-only">Open menu</span>
          <svg aria-hidden width="20" height="20" viewBox="0 0 20 20" {...trazo}>
            <path d="M3.5 6h13M3.5 10h13M3.5 14h13" />
          </svg>
        </button>
      </header>

      {abierto && (
        <div className="fixed inset-0 z-30 md:hidden">
          <button type="button" aria-label="Close menu" className="absolute inset-0 bg-ink/30" onClick={() => setAbierto(false)} />
          <div
            id="menu-movil"
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
            onClick={(e) => (e.target as HTMLElement).closest("a") && setAbierto(false)}
            className="absolute inset-y-0 left-0 flex w-72 max-w-[85%] flex-col gap-8 bg-surface px-3 py-5"
          >
            <Marca />
            {menu}
            <div className="mt-auto flex items-center gap-2.5 border-t border-rule px-1 pt-4">{cuenta}</div>
          </div>
        </div>
      )}
    </>
  );
}

/**
 * Puts the menu beside every page except the ones with a layout of their own. The menu depends on the URL,
 * which is only known per request, so it streams in its own Suspense and the page itself still prerenders.
 */
export function AppShell({ menu, cuenta, children }: { menu: ReactNode; cuenta: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-full flex-1">
      <Suspense>
        <BarraLateral menu={menu} cuenta={cuenta} />
      </Suspense>
      <div className="flex min-w-0 flex-1 flex-col">
        <Suspense>
          <BarraMovil menu={menu} cuenta={cuenta} />
        </Suspense>
        {children}
      </div>
    </div>
  );
}

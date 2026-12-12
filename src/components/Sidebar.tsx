"use client";
// The app's main menu, on the left. Each kind of user sees its own part: recruiters their jobs and
// candidates, companies the validations they give about people who worked there. Candidates (/me) and
// witnesses (/witness) have pages of their own, without the menu.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useState, type ReactNode } from "react";
import type { Rol } from "@/lib/auth";
import { usePosiciones } from "@/lib/client";
import { LogoMcp } from "./LogoMcp";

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

const I = {
  resumen: (
    <Icono>
      <rect x="3" y="3" width="6" height="7.5" rx="1.5" />
      <rect x="11" y="3" width="6" height="4.5" rx="1.5" />
      <rect x="3" y="12.5" width="6" height="4.5" rx="1.5" />
      <rect x="11" y="9.5" width="6" height="7.5" rx="1.5" />
    </Icono>
  ),
  trabajos: (
    <Icono>
      <rect x="3" y="6" width="14" height="10.5" rx="2" />
      <path d="M7.5 6V4.5a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1V6M3 10.5h14" />
    </Icono>
  ),
  candidatos: (
    <Icono>
      <circle cx="8" cy="7" r="2.8" />
      <path d="M3 16.5c.6-2.8 2.6-4.3 5-4.3s4.4 1.5 5 4.3M13 4.5a2.6 2.6 0 0 1 0 5M15 12.6c1 .7 1.7 2 2 3.9" />
    </Icono>
  ),
  validaciones: (
    <Icono>
      <path d="M10 2.5 16 5v4.5c0 3.8-2.6 6.6-6 8-3.4-1.4-6-4.2-6-8V5z" />
      <path d="m7.3 10 1.9 1.9L13 8.2" />
    </Icono>
  ),
};

/** Each kind of account has its own workspace: what it is called and its sections. */
const ESPACIOS: Record<Exclude<Rol, "candidato">, { nombre: string; entradas: Entrada[] }> = {
  recruiter: {
    nombre: "Hiring",
    entradas: [
      { href: "/", texto: "Overview", activa: (r) => r === "/", icono: I.resumen },
      { href: "/positions", texto: "My jobs", activa: (r) => r.startsWith("/positions") || r.startsWith("/import"), icono: I.trabajos },
      { href: "/candidates", texto: "Candidates", activa: (r) => r.startsWith("/candidates"), icono: I.candidatos },
    ],
  },
  empresa: {
    nombre: "Company",
    entradas: [{ href: "/validations", texto: "My validations", activa: (r) => r.startsWith("/validations"), icono: I.validaciones }],
  },
};

const fila = (activa: boolean) =>
  `flex min-h-10 items-center gap-3 rounded-control px-3 text-sm focus-visible:outline-2 focus-visible:outline-accent ${
    activa ? "bg-none-tint font-semibold text-ink" : "font-medium text-muted hover:bg-none-tint hover:text-ink"
  }`;

/** The recruiter's jobs, under "My jobs": the applicants live inside each one. */
function TrabajosDelMenu({ ruta }: { ruta: string }) {
  const { posiciones } = usePosiciones();
  if (!posiciones?.length) return null;
  const TOPE = 7;
  return (
    <ul className="ml-[21px] flex flex-col border-l border-rule pl-2">
      {posiciones.slice(0, TOPE).map((p) => {
        const activa = ruta === `/positions/${p.id}` || ruta.startsWith(`/positions/${p.id}/`);
        return (
          <li key={p.id}>
            <Link
              href={`/positions/${p.id}`}
              aria-current={activa ? "page" : undefined}
              className={`flex min-h-9 items-center justify-between gap-2 rounded-control px-2.5 text-[13px] ${
                activa ? "bg-none-tint font-semibold text-ink" : "text-muted hover:bg-none-tint hover:text-ink"
              }`}
            >
              <span className="truncate">{p.titulo}</span>
              <span className={`shrink-0 text-xs tabular-nums ${activa ? "text-ink" : "text-muted"}`}>
                {p.candidatos.length}
                <span className="sr-only"> applicants</span>
              </span>
            </Link>
          </li>
        );
      })}
      {posiciones.length > TOPE && (
        <li>
          <Link href="/positions" className="flex min-h-9 items-center px-2.5 text-[13px] font-medium text-accent hover:underline">
            All {posiciones.length} jobs
          </Link>
        </li>
      )}
    </ul>
  );
}

/** The signed-in user's workspace: whose it is, then its sections. */
export function Menu({ rol, empresa }: { rol: Rol; empresa?: string }) {
  const ruta = usePathname();
  const espacio = ESPACIOS[rol === "candidato" ? "recruiter" : rol];
  const enTrabajo = ruta.startsWith("/positions/");
  return (
    <nav aria-label="Main" className="flex flex-col gap-5">
      <div className="flex items-center gap-3 rounded-panel border border-rule px-3 py-2.5">
        <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-ink text-sm font-bold text-white">
          {(empresa || "F").slice(0, 1).toUpperCase()}
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-sm font-semibold text-ink">{empresa || "Your company"}</span>
          <span className="truncate text-xs text-muted">{espacio.nombre} workspace</span>
        </span>
      </div>
      <div className="flex flex-col gap-1">
        {espacio.entradas.map((e) => {
          // Inside a job, the job itself is the current page and "My jobs" is its parent.
          const activa = e.activa(ruta) && !(e.href === "/positions" && enTrabajo);
          return (
            <div key={e.href} className="flex flex-col gap-1">
              <Link href={e.href} aria-current={activa ? "page" : undefined} className={fila(activa)}>
                {e.icono}
                {e.texto}
              </Link>
              {e.href === "/positions" && <TrabajosDelMenu ruta={ruta} />}
            </div>
          );
        })}
      </div>
    </nav>
  );
}

/** Tools that are not part of the daily flow, at the foot of the menu. */
function Extras({ rol }: { rol: Rol }) {
  const ruta = usePathname();
  if (rol !== "recruiter") return null;
  return (
    <Link href="/connect" aria-current={ruta.startsWith("/connect") ? "page" : undefined} className={fila(ruta.startsWith("/connect"))}>
      <LogoMcp size={18} grosor={15} />
      Connect your AI assistant
    </Link>
  );
}
export { Extras as MenuExtras };

/** Pages with a layout of their own: sign-in, the candidate's area, the witness conversation and the OAuth consent. */
function sinMenu(ruta: string) {
  return ["/login", "/me", "/witness", "/oauth"].some((b) => ruta === b || ruta.startsWith(`${b}/`));
}

/** The product mark (public/logo.svg): three lines of a CV and the tick that checks them, on the accent tile. */
export const Sello = ({ lado = 28 }: { lado?: number }) => (
  <svg aria-hidden width={lado} height={lado} viewBox="0 0 32 32" fill="none">
    <rect width="32" height="32" rx="9" fill="var(--color-accent)" />
    <g stroke="#fff" strokeLinecap="round" strokeLinejoin="round">
      <g strokeWidth="2.2" strokeOpacity=".6">
        <path d="M6.5 11.5h6" />
        <path d="M5 16.5h4.5" />
        <path d="M7.5 21.5h4" />
      </g>
      <path d="M13.5 16.8l4 4L26 11" strokeWidth="3" />
    </g>
  </svg>
);

const Marca = () => (
  <Link href="/" className="flex items-center gap-2.5 px-2 text-[17px] font-bold tracking-[-0.02em]">
    <Sello />
    Fast check
  </Link>
);

/** The menu on the left, from md up. */
function BarraLateral({ menu, cuenta, extras }: { menu: ReactNode; cuenta: ReactNode; extras: ReactNode }) {
  if (sinMenu(usePathname())) return null;
  return (
    <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-6 overflow-y-auto border-r border-rule bg-surface px-3 py-5 md:flex">
      <Marca />
      {menu}
      <div className="mt-auto flex flex-col gap-3">
        {extras}
        <div className="flex items-center gap-2.5 border-t border-rule px-1 pt-4">{cuenta}</div>
      </div>
    </aside>
  );
}

/** Below md: a top bar whose button opens the menu as a drawer. */
function BarraMovil({ menu, cuenta, extras }: { menu: ReactNode; cuenta: ReactNode; extras: ReactNode }) {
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
            className="absolute inset-y-0 left-0 flex w-72 max-w-[85%] flex-col gap-6 overflow-y-auto bg-surface px-3 py-5"
          >
            <Marca />
            {menu}
            <div className="mt-auto flex flex-col gap-3">
        {extras}
        <div className="flex items-center gap-2.5 border-t border-rule px-1 pt-4">{cuenta}</div>
      </div>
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
export function AppShell({ menu, cuenta, extras, children }: { menu: ReactNode; cuenta: ReactNode; extras?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-full flex-1">
      <Suspense>
        <BarraLateral menu={menu} cuenta={cuenta} extras={extras} />
      </Suspense>
      <div className="flex min-w-0 flex-1 flex-col">
        <Suspense>
          <BarraMovil menu={menu} cuenta={cuenta} extras={extras} />
        </Suspense>
        {children}
      </div>
    </div>
  );
}

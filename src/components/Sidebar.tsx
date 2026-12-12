"use client";
// The app's main menu, on the left. Each kind of user sees its own part: recruiters their action queue,
// jobs, candidates and quick CV check; companies the validations they give about former employees.
// Candidates (/me) and witnesses (/witness) have pages of their own, without the menu.
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Rol } from "@/lib/auth";
import { usePosiciones } from "@/lib/client";
import { prioridad } from "@/lib/priority";
import { LogoMcp } from "./LogoMcp";

interface Entrada {
  href: string;
  texto: string;
  icono: ReactNode;
  activa: (ruta: string) => boolean;
  badge?: number;
}

const trazo = { fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const Icono = ({ children }: { children: ReactNode }) => (
  <svg aria-hidden width="17" height="17" viewBox="0 0 20 20" {...trazo}>
    {children}
  </svg>
);

const I = {
  resumen: (
    <Icono>
      <path d="M3.5 5.5h13M3.5 10h9M3.5 14.5h13" />
      <circle cx="15.5" cy="10" r="1.8" />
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
  comprobar: (
    <Icono>
      <path d="M11.5 2.5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7z" />
      <path d="M11.5 2.5V7H16M7.2 12.2l1.8 1.8 3.8-3.8" />
    </Icono>
  ),
  validaciones: (
    <Icono>
      <path d="M10 2.5 16 5v4.5c0 3.8-2.6 6.6-6 8-3.4-1.4-6-4.2-6-8V5z" />
      <path d="m7.3 10 1.9 1.9L13 8.2" />
    </Icono>
  ),
};

// One nav item: a row in the mobile drawer, a word on the top bar.
const fila = (activa: boolean) =>
  `flex min-h-10 items-center gap-2.5 rounded-control px-2 text-[15px] transition-colors duration-[120ms] md:min-h-8 md:rounded-full md:px-3 md:text-[14px] ${
    activa ? "font-medium text-ink md:bg-side" : "text-ink/70 hover:text-ink"
  }`;

/** The recruiter's jobs, under "Jobs": the applicants live inside each one. */
function TrabajosDelMenu({ ruta }: { ruta: string }) {
  const { posiciones } = usePosiciones();
  if (!posiciones?.length) return null;
  const TOPE = 7;
  return (
    <div className="flex flex-col gap-0.5 md:hidden">
      <p className="px-2 pb-1 text-[13px] text-muted">Your jobs</p>
      <ul className="flex flex-col gap-px">
        {posiciones.slice(0, TOPE).map((p) => {
          const activa = ruta === `/positions/${p.id}` || ruta.startsWith(`/positions/${p.id}/`);
          const riesgo = p.candidatos.filter((c) => c.resultado?.veredicto === "Alto riesgo").length;
          return (
            <li key={p.id}>
              <Link href={`/positions/${p.id}`} aria-current={activa ? "page" : undefined} className={`${fila(activa)} justify-between`}>
                <span className="truncate">{p.titulo}</span>
                <span className="flex shrink-0 items-center gap-1.5 text-[12px] tabular-nums text-muted">
                  {riesgo > 0 && <span aria-label={`${riesgo} high risk`} className="h-1.5 w-1.5 rounded-full bg-risk" />}
                  {p.candidatos.length}
                </span>
              </Link>
            </li>
          );
        })}
        {posiciones.length > TOPE && (
          <li>
            <Link href="/positions" className="flex min-h-8 items-center px-2 text-[13px] font-semibold text-accent">
              All {posiciones.length} jobs
            </Link>
          </li>
        )}
      </ul>
    </div>
  );
}

/** The signed-in user's workspace: product mark, company pill, then its sections. */
export function Menu({ rol, empresa }: { rol: Rol; empresa?: string }) {
  const ruta = usePathname();
  const { posiciones } = usePosiciones();

  const pendientesTriage = useMemo(() => {
    if (!posiciones || rol !== "recruiter") return 0;
    return posiciones.reduce(
      (sum, p) =>
        sum +
        p.candidatos.filter((c) => c.estado === "pendiente" || c.estado === "error" || prioridad(c, p.requisitos).nivel === "alta").length,
      0,
    );
  }, [posiciones, rol]);

  const entradas: Entrada[] =
    rol === "empresa"
      ? [{ href: "/validations", texto: "My validations", activa: (r) => r.startsWith("/validations"), icono: I.validaciones }]
      : [
          { href: "/", texto: "Home", activa: (r) => r === "/", icono: I.resumen, badge: pendientesTriage },
          { href: "/positions", texto: "Jobs", activa: (r) => r.startsWith("/positions") || r.startsWith("/import"), icono: I.trabajos },
          { href: "/candidates", texto: "Candidates", activa: (r) => r.startsWith("/candidates"), icono: I.candidatos },
        ];

  const enTrabajo = ruta.startsWith("/positions/");

  return (
    <nav aria-label="Main" className="flex flex-col gap-5 md:flex-row md:items-center md:gap-6">
      <Link href="/" className="flex items-center gap-2.5 px-2 md:px-0">
        <Sello lado={22} />
        <span className="flex items-baseline gap-2 whitespace-nowrap text-[15px] font-semibold tracking-[-0.01em] text-ink">
          RefCheck
          {empresa && <span className="font-normal text-muted">{empresa}</span>}
        </span>
      </Link>

      <div className="flex flex-col md:flex-row md:gap-1">
        {entradas.map((e) => {
          const activa = e.activa(ruta) && !(e.href === "/positions" && enTrabajo);
          return (
            <Link key={e.href} href={e.href} aria-current={activa ? "page" : undefined} className={fila(activa)}>
              <span className="md:hidden">{e.icono}</span>
              <span className="flex-1 truncate">{e.texto}</span>
              {e.badge !== undefined && e.badge > 0 && (
                <span className="min-w-[18px] rounded-full bg-risk px-1.5 text-center text-[11px] font-semibold leading-[18px] text-surface">{e.badge}</span>
              )}
            </Link>
          );
        })}
      </div>

      {rol === "recruiter" && <TrabajosDelMenu ruta={ruta} />}
    </nav>
  );
}

/** Tools that are not part of the daily flow, at the foot of the menu. */
function Extras({ rol }: { rol: Rol }) {
  const ruta = usePathname();
  if (rol !== "recruiter") return null;
  return (
    <Link href="/connect" aria-current={ruta.startsWith("/connect") ? "page" : undefined} className={fila(ruta.startsWith("/connect"))}>
      <LogoMcp size={15} grosor={15} />
      <span className="whitespace-nowrap">Connect AI</span>
    </Link>
  );
}
export { Extras as MenuExtras };

/** Pages with a layout of their own: sign-in, the candidate's area, the witness conversation and the OAuth consent. */
function sinMenu(ruta: string) {
  return ["/login", "/me", "/witness", "/oauth"].some((b) => ruta === b || ruta.startsWith(`${b}/`));
}

/** The product mark (public/logo.svg): three lines of a CV and the tick that checks them, on the accent tile. */
export const Sello = ({ lado = 26 }: { lado?: number }) => (
  <svg aria-hidden width={lado} height={lado} viewBox="0 0 32 32" fill="none">
    <rect width="32" height="32" rx="8" fill="var(--color-ink)" />
    <g stroke="var(--color-surface)" strokeLinecap="round" strokeLinejoin="round">
      <g strokeWidth="2.2" strokeOpacity=".55">
        <path d="M6.5 11.5h6" />
        <path d="M6.5 16.5h4" />
        <path d="M6.5 21.5h5" />
      </g>
      <path d="M14 16.8l4 4L26 11" strokeWidth="3" />
    </g>
  </svg>
);

const Marca = () => (
  <Link href="/" className="flex items-center gap-2.5 text-[14px] font-medium tracking-[-0.01em] text-ink">
    <Sello />
    RefCheck
  </Link>
);

/** The bar across the top, from md up: where you are, search across candidates, and the thing you create. */
function BarraLateral({ menu, cuenta, extras }: { menu: ReactNode; cuenta: ReactNode; extras: ReactNode }) {
  const ruta = usePathname();
  const router = useRouter();
  const [q, setQ] = useState("");
  if (sinMenu(ruta)) return null;
  const reclutador = !ruta.startsWith("/validations");
  return (
    <header className="sticky top-0 z-20 hidden h-12 shrink-0 items-center gap-6 bg-paper/80 px-8 backdrop-blur-xl md:flex">
      {menu}
      <div className="ml-auto flex items-center gap-5">
        {reclutador && (
          <form
            role="search"
            className="relative hidden lg:block"
            onSubmit={(e) => {
              e.preventDefault();
              router.push(q.trim() ? `/candidates?q=${encodeURIComponent(q.trim())}` : "/candidates");
            }}
          >
            <svg aria-hidden width="14" height="14" viewBox="0 0 20 20" {...trazo} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted">
              <circle cx="9" cy="9" r="5.5" />
              <path d="m13.5 13.5 3.5 3.5" />
            </svg>
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search candidates"
              aria-label="Search candidates"
              className="h-8 w-52 rounded-full bg-side pl-8 pr-3 text-[14px] text-ink placeholder:text-muted"
            />
          </form>
        )}
        <div className="hidden xl:block">{extras}</div>
        {reclutador && (
          <Link href="/import" className="inline-flex min-h-8 items-center gap-1.5 rounded-full bg-ink px-3.5 text-[14px] font-medium text-surface hover:bg-ink/85">
            <span aria-hidden className="text-[15px] leading-none">+</span> Add job
          </Link>
        )}
        <div className="flex max-w-56 items-center gap-2.5">{cuenta}</div>
      </div>
    </header>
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
      <header className="sticky top-0 z-20 flex min-h-14 items-center justify-between border-b border-rule bg-paper/90 px-3 backdrop-blur md:hidden">
        <Marca />
        <button
          type="button"
          onClick={() => setAbierto(true)}
          aria-expanded={abierto}
          aria-controls="menu-movil"
          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-control text-ink hover:bg-none-tint"
        >
          <span className="sr-only">Open menu</span>
          <svg aria-hidden width="20" height="20" viewBox="0 0 20 20" {...trazo}>
            <path d="M3.5 6h13M3.5 10h13M3.5 14h13" />
          </svg>
        </button>
      </header>

      {abierto && (
        <div className="fixed inset-0 z-30 md:hidden">
          <button type="button" aria-label="Close menu" className="absolute inset-0 bg-black/25" onClick={() => setAbierto(false)} />
          <div
            id="menu-movil"
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
            onClick={(e) => (e.target as HTMLElement).closest("a") && setAbierto(false)}
            className="absolute inset-y-0 left-0 flex w-72 max-w-[85%] flex-col gap-5 overflow-y-auto bg-surface px-3 py-4"
          >
            {menu}
            <div className="mt-auto flex flex-col gap-2.5">
              {extras}
              <div className="flex items-center gap-2.5 border-t border-rule px-1 pt-3.5">{cuenta}</div>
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
    <div className="flex min-h-full flex-1 flex-col">
      <Suspense>
        <BarraLateral menu={menu} cuenta={cuenta} extras={extras} />
        <BarraMovil menu={menu} cuenta={cuenta} extras={extras} />
      </Suspense>
      {children}
    </div>
  );
}

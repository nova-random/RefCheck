"use client";
// Small pieces of the landing's flow animation: the three sources a line falls through,
// the result of one check, the verdict stamp. Icons follow src/app/login/iconos.tsx (24px grid, 1.5 stroke).
import type { ReactNode } from "react";
import { PlatformLogo } from "@/components/PlatformLogo";
import { Estado, Marca, type Tono } from "@/components/ui";
import type { Intento, Veredicto, Via } from "./guion";

function Icono({ children, className = "h-6 w-6" }: { children: ReactNode; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="square" strokeLinejoin="miter" aria-hidden className={`shrink-0 ${className}`}>
      {children}
    </svg>
  );
}

/** The RefCheck database: the cylinder from the whiteboard. */
export const IconoBase = ({ className }: { className?: string }) => (
  <Icono className={className}>
    <ellipse cx="12" cy="5.5" rx="7" ry="2.5" />
    <path d="M5 5.5v13c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-13" />
    <path d="M5 12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5" />
  </Icono>
);

/** The reference call: a phone. */
export const IconoLlamada = ({ className }: { className?: string }) => (
  <Icono className={className}>
    <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4c0 .6-.4 1-1 1A16 16 0 0 1 4 5c0-.6.4-1 1-1z" />
  </Icono>
);

export const FUENTE: Record<Via, { nombre: string; detalle: string }> = {
  db: { nombre: "RefCheck database", detalle: "Employer records and past checks" },
  agentes: { nombre: "RefCheck agents", detalle: "Ask official registers and the web" },
  ref: { nombre: "Reference call", detalle: "Someone who worked with them" },
};

export function IconoFuente({ via, className = "h-5 w-5" }: { via: Via; className?: string }) {
  if (via === "db") return <IconoBase className={className} />;
  if (via === "agentes") return <PlatformLogo id="claude" nombre="Claude" tam={18} />;
  return <IconoLlamada className={className} />;
}

const TEXTO_INTENTO: Record<Intento, string> = { pregunta: "Checking", no: "No record", ok: "Confirmed", riesgo: "Rejected" };
const TONO_INTENTO: Record<Intento, Tono> = { pregunta: "pendiente", no: "ninguno", ok: "ok", riesgo: "riesgo" };

/** One source's answer for one line. Claude and the reference say "Can't confirm" rather than "No record". */
export function Respuesta({ intento, via, corta }: { intento: Intento; via: Via; corta?: boolean }) {
  const texto = intento === "no" && via !== "db" ? "Can't confirm" : TEXTO_INTENTO[intento];
  if (corta)
    return (
      <span title={texto} className="inline-flex">
        <Marca tono={TONO_INTENTO[intento]} className="h-2.5 w-2.5" />
        <span className="sr-only">{texto}</span>
      </span>
    );
  return <Estado tono={TONO_INTENTO[intento]}>{texto}</Estado>;
}

/** The verdict as the whiteboard draws it: a circled tick or cross, then the word, in its state colour. */
export function Sello({ veredicto, grande }: { veredicto: Veredicto; grande?: boolean }) {
  const ok = veredicto === "Accept";
  const lado = grande ? "h-14 w-14" : "h-5 w-5";
  return (
    <span className={`inline-flex items-center ${grande ? "gap-3" : "gap-1.5"} ${ok ? "text-ok" : "text-risk"}`}>
      <span className={`flex ${lado} shrink-0 items-center justify-center rounded-full border-current ${grande ? "border-[3px]" : "border-[1.5px]"}`}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={grande ? 2.5 : 3} aria-hidden className={grande ? "h-7 w-7" : "h-3 w-3"}>
          {ok ? <path d="m5 12.5 4.5 4.5L19 7.5" /> : <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />}
        </svg>
      </span>
      <span className={grande ? "text-[28px] font-semibold tracking-[-0.02em]" : "text-[13px] font-medium"}>{veredicto}</span>
    </span>
  );
}

/** The inset well the scene plays in, like the sign-in page's scene. */
export const pozo = "relative rounded-[28px] bg-paper p-4 shadow-[inset_0_2px_6px_rgb(0_0_0/0.07),inset_0_0_0_1px_rgb(0_0_0/0.04)] sm:p-6";
/** A sheet of paper over the well. */
export const hoja = "rounded-panel bg-surface shadow-[0_1px_2px_rgb(0_0_0/0.05),0_12px_32px_-16px_rgb(0_0_0/0.22)]";
export const mov = "transition-[opacity,transform,background-color,color] duration-300 ease-out motion-reduce:transition-none";

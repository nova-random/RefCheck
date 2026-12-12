// The sign-in page's flow icons, drawn for Fast check rather than taken from a set: one 24px grid, 1.5px
// stroke in the current colour, square caps and mitred corners, so they read like the square state
// markers and the ruled lines of the report (DESIGN.md §3, §8). Decorative: the text next to each says
// what it means.
import type { ReactNode } from "react";

function Icono({ children, className = "h-6 w-6" }: { children: ReactNode; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="square" strokeLinejoin="miter" aria-hidden className={`shrink-0 ${className}`}>
      {children}
    </svg>
  );
}

type P = { className?: string };

/** A job posting going out. */
export const IconoAnuncio = (p: P) => (
  <Icono {...p}>
    <path d="M3 10v4h3l7 4V6l-7 4H3z" />
    <path d="M16.5 9.5c.9 1.2.9 3.8 0 5" />
    <path d="M19 7.5c2 2.4 2 6.6 0 9" />
  </Icono>
);

/** A CV as a file. */
export const IconoPdf = (p: P) => (
  <Icono {...p}>
    <path d="M6 3h8l4 4v14H6z" />
    <path d="M14 3v4h4" />
    <path d="M9 12h6M9 15h6M9 18h3" />
  </Icono>
);

/** Reading the CV, line by line. */
export const IconoLupa = (p: P) => (
  <Icono {...p}>
    <circle cx="10.5" cy="10.5" r="6.5" />
    <path d="M15.5 15.5 21 21" />
  </Icono>
);

/** Settled by code against a record. */
export const IconoCodigo = (p: P) => (
  <Icono {...p}>
    <path d="m8 7-5 5 5 5M16 7l5 5-5 5" />
  </Icono>
);

/** Settled by an agent on the web. */
export const IconoWeb = (p: P) => (
  <Icono {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18" />
  </Icono>
);

/** Settled by former colleagues in the Nova network. */
export const IconoRed = (p: P) => (
  <Icono {...p}>
    <circle cx="8" cy="9" r="3" />
    <circle cx="16.5" cy="10" r="2.5" />
    <path d="M3 20c0-3 2.2-5 5-5s5 2 5 5M14.5 15.3c2.8 0 5 1.6 5 4.7" />
  </Icono>
);

/** Settled by a witness on a voice call. */
export const IconoLlamada = (p: P) => (
  <Icono {...p}>
    <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4c0 .6-.4 1-1 1A16 16 0 0 1 4 5c0-.6.4-1 1-1z" />
  </Icono>
);

/** The finished report. */
export const IconoInforme = (p: P) => (
  <Icono {...p}>
    <path d="M5 3h14v18H5z" />
    <path d="m8 8.5 1.5 1.5L12.5 7M8 15.5l1.5 1.5 3-3M15 9h1M15 16h1" />
  </Icono>
);

/** Settled by a witness over chat. */
export const IconoChat = (p: P) => (
  <Icono {...p}>
    <path d="M4 5h16v11H10l-4 3.5V16H4z" />
    <path d="M8 9.5h8M8 12.5h5" />
  </Icono>
);

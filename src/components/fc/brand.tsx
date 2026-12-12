// Shared look of the new screens (My validations, the witness conversation, the candidate's own area):
// one brand blue, ink on white, a display face for titles, and the motif of a paper CV marked up by pen.
import { Bricolage_Grotesque, Caveat, Source_Serif_4 } from "next/font/google";
import type { ReactNode } from "react";

const titulares = Bricolage_Grotesque({ subsets: ["latin"], variable: "--f-titular" });
const papel = Source_Serif_4({ subsets: ["latin"], variable: "--f-papel" });
const boli = Caveat({ subsets: ["latin"], variable: "--f-boli", weight: ["600"] });

/** Put on the page's root element so the three faces are available as CSS variables. */
export const FUENTES = `${titulares.variable} ${papel.variable} ${boli.variable}`;
export const F_TITULAR = { fontFamily: "var(--f-titular), sans-serif" } as const;
export const F_PAPEL = { fontFamily: "var(--f-papel), Georgia, serif" } as const;
export const F_BOLI = { fontFamily: "var(--f-boli), cursive" } as const;

export const AZUL = "#2743D6";
export const TINTA = "#14171F";
export const GRIS = "#555B69";

export function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden>
      <rect width="32" height="32" rx="7" fill={AZUL} />
      <path d="M8.5 10.5h15" stroke="#fff" strokeOpacity=".55" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M8.5 15.5h8.5" stroke="#fff" strokeOpacity=".55" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M9 20.8l3.6 3.4 10-10.4" stroke="#fff" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// ---------- the four outcomes of a CV line ----------
export type Estado = "verificada" | "matizada" | "desmentida" | "pendiente";
export const ESTADO: Record<Estado, { texto: string; boli: string; fondo: string; borde: string }> = {
  verificada: { texto: "Confirmed", boli: "#1B8A4B", fondo: "#EEF8F1", borde: "#BFE3CC" },
  matizada: { texto: "Corrected", boli: "#B86E00", fondo: "#FFF6E5", borde: "#F1D9A6" },
  desmentida: { texto: "Refuted", boli: "#D22F27", fondo: "#FDF1F0", borde: "#F3C5C1" },
  pendiente: { texto: "Not checked yet", boli: "#6B7280", fondo: "#F3F4F6", borde: "#DADDE3" },
};

/** The reviewer's pen mark for an outcome: check, wavy dash, cross or question mark. */
export function Marca({ estado, size = 22 }: { estado: Estado; size?: number }) {
  const color = ESTADO[estado].boli;
  const trazo = { stroke: color, strokeWidth: 2.4, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, fill: "none" };
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden className="shrink-0">
      {estado === "verificada" && <path d="M3 13 C 5 15, 7 18, 9 21 C 12 14, 17 8, 22 4" {...trazo} />}
      {estado === "matizada" && <path d="M2 13 C 6 7, 10 18, 14 12 S 20 9, 22 13" {...trazo} />}
      {estado === "desmentida" && <path d="M5 5 L 19 19 M 19 5 L 5 19" {...trazo} />}
      {estado === "pendiente" && (
        <text x="12" y="20" textAnchor="middle" fontSize="22" fill={color} style={F_BOLI}>
          ?
        </text>
      )}
    </svg>
  );
}

export function Etiqueta({ estado, children }: { estado: Estado; children?: ReactNode }) {
  const e = ESTADO[estado];
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border px-2 py-1 text-[12.5px] font-semibold" style={{ color: e.boli, background: e.fondo, borderColor: e.borde }}>
      <Marca estado={estado} size={14} />
      {children ?? e.texto}
    </span>
  );
}

/** A note written by hand in the margin. */
export function Nota({ estado, children }: { estado: Estado; children: ReactNode }) {
  return (
    <span className="inline-block origin-left -rotate-1 text-[19px] leading-6" style={{ ...F_BOLI, color: ESTADO[estado].boli }}>
      {children}
    </span>
  );
}

/**
 * Full-screen shell for pages outside the recruiter's app (the witness and the candidate have no access to it).
 * It covers the shared header on purpose, like the sign-in page.
 */
export function Fuera({ quien, children }: { quien?: ReactNode; children: ReactNode }) {
  return (
    <div className={`${FUENTES} fixed inset-0 z-50 flex flex-col overflow-y-auto bg-[#F6F6F3]`} style={{ color: TINTA }}>
      <header className="border-b border-[#E3E4E8] bg-white">
        <div className="mx-auto flex min-h-16 w-full max-w-5xl items-center gap-3 px-5">
          <Logo size={28} />
          <span className="text-[17px] font-semibold tracking-tight" style={F_TITULAR}>
            Fast check
          </span>
          <span className="ml-auto text-[13.5px] text-[#555B69]">{quien}</span>
        </div>
      </header>
      {children}
    </div>
  );
}

export const boton =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#2743D6] px-4 text-[14.5px] font-semibold text-white transition-colors hover:bg-[#1D34B0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2743D6] disabled:opacity-50";
export const boton2 =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-[#C9CDD6] bg-white px-4 text-[14.5px] font-semibold transition-colors hover:border-[#14171F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2743D6] disabled:opacity-50";
export const entrada =
  "min-h-11 w-full rounded-lg border border-[#C9CDD6] bg-white px-3.5 py-2 text-[15px] placeholder:text-[#8A90A0] outline-none transition-colors focus:border-[#2743D6] focus:ring-2 focus:ring-[#2743D6]/25";

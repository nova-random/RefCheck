"use client";
// Recruiter sign-in. Demo only: there is no account system yet, so any valid-looking e-mail goes in
// and the password is never stored or sent. The page covers the app header on purpose (fixed, full
// viewport) so it can have its own look without touching the shared layout.
//
// Design: a white form on the left; on the right, a CV printed on paper that a reviewer marks up by
// hand, line by line. Colours: --azul for the brand, pen colours (green, amber, red, pencil) for the marks.
import { Bricolage_Grotesque, Caveat, Source_Serif_4 } from "next/font/google";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";

const titulares = Bricolage_Grotesque({ subsets: ["latin"], variable: "--f-titular" });
const papel = Source_Serif_4({ subsets: ["latin"], variable: "--f-papel" });
const boli = Caveat({ subsets: ["latin"], variable: "--f-boli", weight: ["600"] });

const AZUL = "#2743D6";
const TINTA = "#14171F";
const DEMO = { email: "pablo.r@derporis.example", empresa: "Derporis" };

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

// ---------- the right-hand panel: a paper CV marked up by hand ----------
type Estado = "verificada" | "matizada" | "desmentida" | "pendiente";
const BOLI: Record<Estado, string> = { verificada: "#1B8A4B", matizada: "#C27400", desmentida: "#D22F27", pendiente: "#6B7280" };
const LINEAS: { puesto: string; empresa: string; fechas: string; estado: Estado; nota: string }[] = [
  { puesto: "HR business partner", empresa: "Cimenta Global", fechas: "2020 – 2026", estado: "verificada", nota: "Confirmed by the employer" },
  { puesto: "Responsable de RR. HH.", empresa: "Lumio", fechas: "2017 – 2019", estado: "verificada", nota: "Confirmed by two former colleagues" },
  { puesto: "Técnica de selección", empresa: "Grupo Tornal", fechas: "2010 – 2014", estado: "matizada", nota: "Employer says she started in 2011" },
  { puesto: "Directora de marketing y personas", empresa: "Motoria", fechas: "2026", estado: "desmentida", nota: "Employer: never held a director role" },
  { puesto: "Posgrado en Transformación Digital", empresa: "Formación", fechas: "", estado: "pendiente", nota: "Asked a witness, no reply yet" },
];

/** A pen stroke that appears left to right when `visible` turns true. */
function Trazo({ d, color, visible, caja, className }: { d: string; color: string; visible: boolean; caja: string; className: string }) {
  return (
    <svg
      viewBox={caja}
      preserveAspectRatio="none"
      className={`pointer-events-none absolute overflow-visible ${className}`}
      // Revealed left to right, the way a pen moves. A clip is used because dashes break on stretched strokes.
      style={{ clipPath: visible ? "inset(-6px -6px -6px -6px)" : "inset(0 100% 0 0)", transition: visible ? "clip-path .55s ease-out" : "none" }}
      aria-hidden
    >
      <path
        d={d}
        fill="none"
        stroke={color}
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

function Marcado({ children, activo, tipo, color }: { children: ReactNode; activo: boolean; tipo: "tachado" | "subrayado"; color: string }) {
  return (
    <span className="relative inline-block">
      {children}
      {tipo === "tachado" ? (
        <Trazo d="M0 6 C 22 2, 70 9, 100 4" caja="0 0 100 10" color={color} visible={activo} className="-inset-x-1 top-1/2 h-2.5 w-[calc(100%+8px)] -translate-y-1/2" />
      ) : (
        <Trazo d="M0 5 C 20 8, 45 2, 70 6 S 95 4, 100 5" caja="0 0 100 10" color={color} visible={activo} className="inset-x-0 -bottom-1.5 h-2.5 w-full" />
      )}
    </span>
  );
}

function CvEnPapel() {
  // How many lines are already reviewed. Starts complete, then clears and replays for as long as the page is open.
  const [hechas, setHechas] = useState(LINEAS.length);
  const [quieto, setQuieto] = useState(false);
  useEffect(() => setQuieto(window.matchMedia("(prefers-reduced-motion: reduce)").matches), []);
  useEffect(() => {
    if (quieto) return;
    const completa = hechas >= LINEAS.length;
    const t = setTimeout(() => setHechas(completa ? 0 : hechas + 1), completa ? 4500 : hechas === 0 ? 900 : 1300);
    return () => clearTimeout(t);
  }, [hechas, quieto]);

  return (
    <div className="relative w-full max-w-[440px] -rotate-[1.2deg] bg-white px-9 pb-9 pt-8 text-[#14171F] shadow-[0_1px_0_rgba(0,0,0,.06),0_24px_48px_-12px_rgba(8,16,60,.45)]" style={{ fontFamily: "var(--f-papel), Georgia, serif" }}>
      <p className="text-[24px] font-semibold leading-tight">Beatriz V.</p>
      <p className="mt-0.5 text-[13.5px] text-[#555B69]">Recruiter y consultora de RR. HH. · Madrid</p>
      <p className="mt-5 border-b border-[#14171F] pb-1 text-[11.5px] font-semibold uppercase tracking-[0.12em]">Experiencia y formación</p>

      <ul className="mt-1">
        {LINEAS.map((l, i) => {
          const lista = i < hechas;
          const color = BOLI[l.estado];
          return (
            <li key={l.puesto} className="relative border-b border-dotted border-[#C9CDD6] py-3 pl-8 last:border-b-0">
              {/* mark in the margin */}
              <span className="absolute left-0 top-3 h-5 w-6">
                {l.estado === "verificada" && <Trazo d="M2 11 C 4 13, 6 15, 8 18 C 11 11, 16 5, 22 2" caja="0 0 24 20" color={color} visible={lista} className="inset-0 h-full w-full" />}
                {l.estado === "desmentida" && <Trazo d="M3 3 L 19 17 M 19 3 L 3 17" caja="0 0 22 20" color={color} visible={lista} className="inset-0 h-full w-full" />}
                {l.estado === "matizada" && <Trazo d="M2 8 C 6 3, 10 13, 14 8 S 20 5, 22 9" caja="0 0 24 16" color={color} visible={lista} className="inset-x-0 top-1 h-3.5 w-full" />}
                {l.estado === "pendiente" && (
                  <span className="block text-[22px] leading-5 transition-opacity duration-500" style={{ fontFamily: "var(--f-boli), cursive", color, opacity: lista ? 1 : 0 }}>
                    ?
                  </span>
                )}
              </span>

              <p className="text-[15px] font-semibold leading-snug">
                {l.estado === "desmentida" ? (
                  <Marcado activo={lista} tipo="tachado" color={color}>
                    {l.puesto}
                  </Marcado>
                ) : (
                  l.puesto
                )}
              </p>
              <p className="text-[13.5px] text-[#555B69]">
                {l.empresa}
                {l.fechas && " · "}
                {l.estado === "matizada" ? (
                  <Marcado activo={lista} tipo="subrayado" color={color}>
                    {l.fechas}
                  </Marcado>
                ) : (
                  l.fechas
                )}
              </p>
              <p
                className="mt-0.5 origin-left -rotate-1 text-[19px] leading-6 transition-opacity duration-500"
                style={{ fontFamily: "var(--f-boli), cursive", color, opacity: lista ? 1 : 0, transitionDelay: lista ? ".35s" : "0s" }}
              >
                {l.nota}
              </p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// ---------- the form ----------
const campo =
  "h-12 w-full rounded-lg border border-[#C9CDD6] bg-white px-3.5 text-[15px] text-[#14171F] placeholder:text-[#8A90A0] outline-none transition-colors focus:border-[#2743D6] focus:ring-2 focus:ring-[#2743D6]/25";

export default function Login() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [clave, setClave] = useState("");
  const [verClave, setVerClave] = useState(false);
  const [entrando, setEntrando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function alEnviar(e: FormEvent) {
    e.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError("Enter your work email, for example name@company.com.");
    if (!clave) return setError("Enter your password.");
    setError(null);
    setEntrando(true);
    router.push("/");
  }

  return (
    <main
      className={`${titulares.variable} ${papel.variable} ${boli.variable} fixed inset-0 z-50 grid overflow-y-auto bg-white lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]`}
      style={{ color: TINTA }}
    >
      {/* Left: sign in */}
      <section className="flex min-h-full flex-col px-6 py-8 sm:px-14">
        <div className="flex items-center gap-2.5">
          <Logo />
          <span className="text-[19px] font-semibold tracking-tight" style={{ fontFamily: "var(--f-titular), sans-serif" }}>
            Fast check
          </span>
        </div>

        <div className="mx-auto flex w-full max-w-[380px] flex-1 flex-col justify-center py-12">
          <h1 className="text-[38px] font-semibold leading-[1.05] tracking-tight" style={{ fontFamily: "var(--f-titular), sans-serif" }}>
            Recruiter sign-in
          </h1>
          <p className="mt-3 text-[15.5px] leading-relaxed text-[#555B69]">Sign in to see your open positions and which candidates to validate first.</p>

          <form onSubmit={alEnviar} noValidate className="mt-8 flex flex-col gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="text-[14px] font-medium">Work email</span>
              <input id="login-correo" type="email" autoComplete="username" placeholder="name@company.com" value={email} onChange={(e) => setEmail(e.target.value)} className={campo} />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-[14px] font-medium">Password</span>
              <span className="relative">
                <input
                  id="login-clave"
                  type={verClave ? "text" : "password"}
                  autoComplete="current-password"
                  value={clave}
                  onChange={(e) => setClave(e.target.value)}
                  className={`${campo} pr-20`}
                />
                <button
                  type="button"
                  onClick={() => setVerClave((v) => !v)}
                  aria-pressed={verClave}
                  className="absolute inset-y-0 right-1.5 my-auto h-9 rounded-md px-2.5 text-[13px] font-semibold text-[#555B69] hover:text-[#14171F] focus-visible:outline-2 focus-visible:outline-[#2743D6]"
                >
                  {verClave ? "Hide" : "Show"}
                </button>
              </span>
            </label>

            {error && (
              <p role="alert" className="border-l-[3px] border-[#D22F27] bg-[#FDF1F0] px-3.5 py-2.5 text-[14px] text-[#8F1D17]">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={entrando}
              className="mt-1 h-12 rounded-lg bg-[#2743D6] text-[15px] font-semibold text-white transition-colors hover:bg-[#1D34B0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2743D6] disabled:opacity-60"
            >
              {entrando ? "Signing in…" : "Sign in"}
            </button>
          </form>

          <p className="mt-6 text-[14px] text-[#555B69]">
            Just looking?{" "}
            <button
              type="button"
              disabled={entrando}
              onClick={() => {
                setEntrando(true);
                router.push("/");
              }}
              className="font-semibold text-[#2743D6] underline decoration-[#2743D6]/40 underline-offset-4 hover:decoration-[#2743D6] focus-visible:outline-2 focus-visible:outline-[#2743D6]"
            >
              Use the demo account
            </button>{" "}
            of Pablo R. at {DEMO.empresa}.
          </p>
        </div>

        <p className="text-[13px] leading-relaxed text-[#555B69]">Employers and witnesses are only contacted with the candidate's consent.</p>
      </section>

      {/* Right: what the product does, shown on a paper CV */}
      <section className="hidden min-h-full flex-col items-center justify-center gap-9 bg-[#2743D6] px-12 py-12 lg:flex" aria-label="How a CV is checked">
        <div className="w-full max-w-[440px]">
          <h2 className="text-[28px] font-semibold leading-[1.12] tracking-tight text-white" style={{ fontFamily: "var(--f-titular), sans-serif", textWrap: "balance" }}>
            Every line of the CV,
            <br />
            checked with those who know.
          </h2>
          <p className="mt-3 text-[15.5px] leading-relaxed text-white/80">We ask the employer first. If it is not in the network, we ask people who worked with the candidate.</p>
        </div>
        <CvEnPapel />
      </section>
    </main>
  );
}

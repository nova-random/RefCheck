"use client";
// Recruiter sign-in and sign-up, against Supabase Auth (src/lib/auth.ts). Signing up creates the
// person's company, with them as its first member; each company only ever sees its own positions.
// The page covers the app header on purpose (fixed, full viewport) so it can have its own look
// without touching the shared layout.
//
// Design (DESIGN.md): the form on the left; on the right, a sample CV with each line's outcome, the way
// the product shows it: square state markers, ink on paper, no animation.
import { olvidar } from "@/lib/copy";
import { useState, type FormEvent } from "react";
import { btn1, Estado, tarjeta, type Tono } from "@/components/ui";

const DEMO = { email: "pablo.r@derporis.example", empresa: "Derporis" };

// ---------- the right-hand panel: a sample CV, line by line ----------
type Resultado = "verificada" | "matizada" | "desmentida" | "pendiente";
const TONO: Record<Resultado, Tono> = { verificada: "ok", matizada: "revisar", desmentida: "riesgo", pendiente: "ninguno" };
const NOMBRE: Record<Resultado, string> = { verificada: "Confirmed", matizada: "Corrected", desmentida: "Refuted", pendiente: "Not checked yet" };
const LINEAS: { puesto: string; empresa: string; fechas: string; estado: Resultado; nota: string }[] = [
  { puesto: "HR business partner", empresa: "Cimenta Global", fechas: "2020–2026", estado: "verificada", nota: "Confirmed by the employer" },
  { puesto: "Responsable de RR. HH.", empresa: "Lumio", fechas: "2017–2019", estado: "verificada", nota: "Confirmed by two former colleagues" },
  { puesto: "Técnica de selección", empresa: "Grupo Tornal", fechas: "2010–2014", estado: "matizada", nota: "Employer says she started in 2011" },
  { puesto: "Directora de marketing y personas", empresa: "Motoria", fechas: "2026", estado: "desmentida", nota: "Employer: never held a director role" },
  { puesto: "Posgrado en Transformación Digital", empresa: "Formación", fechas: "", estado: "pendiente", nota: "Asked a witness, no reply yet" },
];

function CvDeEjemplo() {
  return (
    <div className={`${tarjeta} w-full max-w-[460px] px-7 pb-6 pt-6`}>
      <p className="text-[22px] font-bold leading-tight tracking-[-0.02em]">Beatriz V.</p>
      <p className="mt-0.5 text-[13px] text-muted">Recruiter y consultora de RR. HH. · Madrid</p>
      <p className="mt-5 border-b-2 border-ink pb-1 text-[13px] font-semibold text-muted">Experiencia y formación</p>
      <ul className="divide-y divide-rule">
        {LINEAS.map((l) => (
          <li key={l.puesto} className="py-3">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <p className={`text-[15px] font-semibold leading-snug ${l.estado === "desmentida" ? "line-through decoration-risk decoration-2" : ""}`}>{l.puesto}</p>
              <Estado tono={TONO[l.estado]}>{NOMBRE[l.estado]}</Estado>
            </div>
            <p className="text-[13px] text-muted">
              {l.empresa}
              {l.fechas && (
                <>
                  {" · "}
                  <span className="font-mono tabular-nums">{l.fechas}</span>
                </>
              )}
            </p>
            <p className="mt-0.5 text-[13px]">{l.nota}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---------- the form ----------
const campo =
  "min-h-12 w-full rounded-control border border-control-border bg-surface px-3.5 text-[15px] text-ink placeholder:text-muted";

/** Where to go once signed in: the page that sent you here, or the positions. */
function destino() {
  const next = new URLSearchParams(window.location.search).get("next");
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
}

export default function Login() {
  const [modo, setModo] = useState<"entrar" | "registro">("entrar");
  const [nombre, setNombre] = useState("");
  const [empresa, setEmpresa] = useState("");
  const [email, setEmail] = useState("");
  const [clave, setClave] = useState("");
  const [verClave, setVerClave] = useState(false);
  const [entrando, setEntrando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const registro = modo === "registro";

  async function enviar(ruta: string, cuerpo?: unknown) {
    setError(null);
    setEntrando(true);
    try {
      const r = await fetch(ruta, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: cuerpo ? JSON.stringify(cuerpo) : undefined,
      });
      const d = (await r.json().catch(() => ({}))) as { error?: string };
      if (!r.ok) throw new Error(d.error ?? `Error ${r.status}`);
      olvidar(); // a copy kept by this browser belongs to whoever used it before
      window.location.assign(destino()); // full load, so the header shows who is signed in
    } catch (e) {
      setError((e as Error).message);
      setEntrando(false);
    }
  }

  function alEnviar(e: FormEvent) {
    e.preventDefault();
    if (registro && !nombre.trim()) return setError("Enter your name.");
    if (registro && !empresa.trim()) return setError("Enter your company.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError("Enter your work email, for example name@company.com.");
    if (!clave) return setError("Enter your password.");
    if (registro && clave.length < 8) return setError("Use a longer password: at least 8 characters.");
    void enviar(registro ? "/api/auth/signup" : "/api/auth/login", { nombre, empresa, email, password: clave });
  }

  return (
    <main className="fixed inset-0 z-50 grid overflow-y-auto bg-surface text-ink lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      {/* Left: sign in */}
      <section className="flex min-h-full flex-col px-6 py-8 sm:px-14">
        <p className="text-[17px] font-bold tracking-[-0.01em]">Fast check</p>

        <div className="mx-auto flex w-full max-w-[380px] flex-1 flex-col justify-center py-12">
          <h1 className="text-[32px] font-bold leading-tight tracking-[-0.025em]">
            {registro ? "Create your account" : "Recruiter sign-in"}
          </h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted">
            {registro
              ? "Your company gets its own space: only its members see its positions and candidates."
              : "Sign in to see your open positions and which candidates to validate first."}
          </p>

          <form onSubmit={alEnviar} noValidate className="mt-8 flex flex-col gap-4">
            {registro && (
              <>
                <label className="flex flex-col gap-1.5">
                  <span className="text-[14px] font-medium">Your name</span>
                  <input id="login-nombre" autoComplete="name" value={nombre} onChange={(e) => setNombre(e.target.value)} className={campo} />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="text-[14px] font-medium">Company</span>
                  <input id="login-empresa" autoComplete="organization" value={empresa} onChange={(e) => setEmpresa(e.target.value)} className={campo} />
                </label>
              </>
            )}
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
                  autoComplete={registro ? "new-password" : "current-password"}
                  value={clave}
                  onChange={(e) => setClave(e.target.value)}
                  className={`${campo} pr-20`}
                />
                <button
                  type="button"
                  onClick={() => setVerClave((v) => !v)}
                  aria-pressed={verClave}
                  className="absolute inset-y-0 right-1 my-auto h-10 rounded-control px-2.5 text-[13px] font-semibold text-muted hover:bg-none-tint hover:text-ink"
                >
                  {verClave ? "Hide" : "Show"}
                </button>
              </span>
            </label>

            {error && (
              <p role="alert" className="flex items-start gap-2.5 rounded-control bg-risk-tint px-3.5 py-2.5 text-[14px] text-risk">
                <span aria-hidden className="mt-[5px] h-[9px] w-[9px] shrink-0 rounded-[1px] bg-risk" />
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={entrando}
              className={`${btn1} mt-1 min-h-12`}
            >
              {entrando ? (registro ? "Creating your account…" : "Signing in…") : registro ? "Create account" : "Sign in"}
            </button>
          </form>

          <p className="mt-5 text-[14px] text-muted">
            {registro ? "Already have an account? " : "New to Fast check? "}
            <button
              type="button"
              disabled={entrando}
              onClick={() => {
                setModo(registro ? "entrar" : "registro");
                setError(null);
              }}
              className="inline-flex min-h-11 items-center font-semibold text-accent underline decoration-accent/40 underline-offset-4 hover:decoration-accent"
            >
              {registro ? "Sign in" : "Create an account"}
            </button>
          </p>

          <p className="mt-6 text-[14px] text-muted">
            Just looking?{" "}
            <button
              type="button"
              disabled={entrando}
              onClick={() => void enviar("/api/auth/demo", { rol: "recruiter" })}
              className="inline-flex min-h-11 items-center font-semibold text-accent underline decoration-accent/40 underline-offset-4 hover:decoration-accent"
            >
              Use the demo account
            </button>{" "}
            of Pablo R., recruiter at {DEMO.empresa}.
          </p>
          <p className="mt-2 text-[14px] text-muted">
            Or see the demo as{" "}
            <button
              type="button"
              disabled={entrando}
              onClick={() => void enviar("/api/auth/demo", { rol: "empresa" })}
              className="inline-flex min-h-11 items-center font-semibold text-accent underline decoration-accent/40 underline-offset-4 hover:decoration-accent"
            >
              a company answering validations
            </button>{" "}
            or as{" "}
            <button
              type="button"
              disabled={entrando}
              onClick={() => void enviar("/api/auth/demo", { rol: "candidato" })}
              className="inline-flex min-h-11 items-center font-semibold text-accent underline decoration-accent/40 underline-offset-4 hover:decoration-accent"
            >
              a candidate
            </button>
            .
          </p>
        </div>

        <p className="text-[13px] leading-relaxed text-muted">Employers and witnesses are only contacted with the candidate’s consent.</p>
      </section>

      {/* Right: what the product does, shown on a paper CV */}
      <section className="hidden min-h-full flex-col items-center justify-center gap-8 border-l border-rule bg-paper px-12 py-12 lg:flex" aria-label="How a CV is checked">
        <div className="w-full max-w-[460px]">
          <h2 className="text-[28px] font-bold leading-[1.15] tracking-[-0.02em]" style={{ textWrap: "balance" }}>
            Every line of the CV, checked with those who know.
          </h2>
          <p className="mt-3 text-[15px] leading-relaxed text-muted">We ask the employer first. If it is not in the network, we ask people who worked with the candidate.</p>
        </div>
        <CvDeEjemplo />
      </section>
    </main>
  );
}

"use client";
// Sign-in and sign-up, against Supabase Auth (src/lib/auth.ts). Signing up creates the person's company,
// with them as its first member; each company only ever sees its own positions. Each account carries its
// role, and signing in lands on that role's start page.
// The page covers the app (fixed, full viewport): a soft panel on the left that shows what the product
// does (a CV with its lines checked), and a short form on the right.
import { olvidar } from "@/lib/copy";
import { useState, type FormEvent } from "react";
import { Sello } from "@/components/Sidebar";

const campo =
  "min-h-12 w-full rounded-control border border-rule bg-surface px-3.5 text-[15px] text-ink placeholder:text-muted hover:border-control-border focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent-tint";

/** Where to go once signed in: the page that sent you here, else the start page of your role. */
function destino(inicio?: string) {
  const next = new URLSearchParams(window.location.search).get("next");
  if (next && next.startsWith("/") && !next.startsWith("//")) return next;
  return inicio && inicio.startsWith("/") ? inicio : "/";
}

// The sample CV on the left panel. Made up: it only shows what a checked CV looks like.
const LINEAS = [
  { puesto: "Data analyst", donde: "Nubeca · 2021 – 2023", estado: "ok", nota: "Confirmed by the company's HR records" },
  { puesto: "BI consultant", donde: "Indarta · 2023 – 2025", estado: "ok", nota: "Confirmed by a former colleague" },
  { puesto: "Head of analytics", donde: "Teselia · 2025 – today", estado: "revisar", nota: "Title on record: Senior analyst" },
] as const;

const TONO = {
  ok: { fondo: "bg-ok-tint", texto: "text-ok", d: "M4.5 8.4l2.4 2.4 4.6-5.3" },
  revisar: { fondo: "bg-review-tint", texto: "text-review", d: "M8 4.5v4.2M8 11.3v.1" },
} as const;

function PanelProducto() {
  return (
    <div
      className="relative hidden overflow-hidden rounded-[28px] lg:flex lg:flex-col lg:justify-between lg:p-12"
      style={{
        background:
          "radial-gradient(120% 90% at 0% 0%, #FFE3D3 0%, transparent 55%), radial-gradient(110% 80% at 100% 10%, #FFD0DE 0%, transparent 60%), radial-gradient(120% 100% at 60% 100%, #F25C7E 0%, #E8436C 45%, #D92B5C 100%)",
      }}
    >
      <p className="flex items-center gap-2.5 text-[17px] font-bold tracking-[-0.02em] text-ink">
        <Sello />
        Fast check
      </p>

      <div className="mx-auto w-full max-w-[430px] py-10">
        <div className="rounded-[22px] bg-white p-6 shadow-[0_30px_60px_-25px_rgb(120_20_50/0.55)]">
          <div className="flex items-center gap-3.5">
            <span aria-hidden className="flex h-12 w-12 items-center justify-center rounded-full bg-accent-tint text-[15px] font-bold text-accent">
              LM
            </span>
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="text-[16px] font-bold">Lucía M.</span>
              <span className="text-[13px] text-muted">Applied for Data lead</span>
            </div>
            <span className="rounded-full bg-ok-tint px-3 py-1 text-[12px] font-semibold text-ok">2 of 3 verified</span>
          </div>
          <ul className="mt-5 flex flex-col">
            {LINEAS.map((l, k) => {
              const t = TONO[l.estado];
              return (
                <li key={l.puesto} className="fc-linea flex items-start gap-3 border-t border-rule py-3.5" style={{ animationDelay: `${0.5 + k * 0.7}s` }}>
                  <span aria-hidden className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${t.fondo} ${t.texto}`}>
                    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d={t.d} />
                    </svg>
                  </span>
                  <span className="flex min-w-0 flex-col">
                    <span className="text-[14px] font-semibold">{l.puesto}</span>
                    <span className="text-[13px] text-muted">{l.donde}</span>
                    <span className={`mt-1 text-[12.5px] font-medium ${t.texto}`}>{l.nota}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      <div className="text-white">
        <p className="max-w-[440px] text-[30px] font-bold leading-[1.12] tracking-[-0.025em]" style={{ textWrap: "balance" }}>
          Every line of a CV, checked before the interview.
        </p>
        <p className="mt-3 max-w-[420px] text-[15px] leading-relaxed text-white/85">
          Against company records first, then with the people who were there. Always with the candidate’s consent.
        </p>
      </div>
    </div>
  );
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

  async function enviar(ruta: string, cuerpo: unknown) {
    setError(null);
    setEntrando(true);
    try {
      const r = await fetch(ruta, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(cuerpo) });
      const d = (await r.json().catch(() => ({}))) as { error?: string; inicio?: string };
      if (!r.ok) throw new Error(d.error ?? `Error ${r.status}`);
      olvidar(); // a copy kept by this browser belongs to whoever used it before
      window.location.assign(destino(d.inicio)); // full load, so the menu shows who is signed in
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
    <div className="fixed inset-0 z-50 grid overflow-y-auto bg-surface p-4 text-ink sm:p-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <style>{`@keyframes fc-linea{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}.fc-linea{animation:fc-linea .5s ease-out both}`}</style>
      <PanelProducto />

      <main className="flex min-h-full flex-col items-center justify-center px-2 py-10 sm:px-8">
        <div className="w-full max-w-[400px]">
          <p className="mb-10 flex items-center gap-2.5 text-[17px] font-bold tracking-[-0.02em] lg:hidden">
            <Sello />
            Fast check
          </p>
          <h1 className="text-[30px] font-bold leading-tight tracking-[-0.025em]">{registro ? "Create your account" : "Welcome back"}</h1>
          <p className="mt-2 text-[15px] leading-relaxed text-muted">
            {registro ? "Your company gets its own space: only its members see its jobs and applicants." : "Sign in to see your jobs and the CVs waiting for you."}
          </p>

          <form onSubmit={alEnviar} noValidate className="mt-8 flex flex-col gap-4">
            {registro && (
              <>
                <label className="flex flex-col gap-1.5">
                  <span className="text-[13px] font-semibold">Your name</span>
                  <input id="login-nombre" autoComplete="name" value={nombre} onChange={(e) => setNombre(e.target.value)} className={campo} />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="text-[13px] font-semibold">Company</span>
                  <input id="login-empresa" autoComplete="organization" value={empresa} onChange={(e) => setEmpresa(e.target.value)} className={campo} />
                </label>
              </>
            )}
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-semibold">Work email</span>
              <input id="login-correo" type="email" autoComplete="username" placeholder="name@company.com" value={email} onChange={(e) => setEmail(e.target.value)} className={campo} />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-semibold">Password</span>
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
                  aria-label={verClave ? "Hide password" : "Show password"}
                  className="absolute inset-y-0 right-1 my-auto h-10 rounded-control px-2.5 text-[13px] font-semibold text-muted hover:bg-none-tint hover:text-ink"
                >
                  {verClave ? "Hide" : "Show"}
                </button>
              </span>
            </label>

            {error && (
              <p role="alert" className="rounded-control bg-risk-tint px-3.5 py-2.5 text-[14px] text-risk">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={entrando}
              className="mt-1 inline-flex min-h-12 items-center justify-center rounded-control bg-accent px-5 text-[15px] font-semibold text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
            >
              {entrando ? (registro ? "Creating your account…" : "Signing in…") : registro ? "Create account" : "Sign in"}
            </button>
          </form>

          <p className="mt-6 text-center text-[14px] text-muted">
            {registro ? "Already have an account? " : "New to Fast check? "}
            <button
              type="button"
              disabled={entrando}
              onClick={() => {
                setModo(registro ? "entrar" : "registro");
                setError(null);
              }}
              className="inline-flex min-h-11 items-center font-semibold text-accent hover:underline disabled:opacity-40"
            >
              {registro ? "Sign in" : "Create an account"}
            </button>
          </p>
        </div>
      </main>
    </div>
  );
}

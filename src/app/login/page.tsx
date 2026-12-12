"use client";
// Sign-in and sign-up, against Supabase Auth (src/lib/auth.ts). Signing up creates the person's company,
// with them as its first member; each company only ever sees its own positions. Each account carries its
// role, and signing in lands on that role's start page.
// The page covers the app header on purpose (fixed, full viewport) so it can have its own look without
// touching the shared layout. It is the front door of the live demo: what Fast check does comes first,
// shown by the animated sample check (CvCheckDemo), and the form sits below it (DESIGN.md §7, §11).
import { olvidar } from "@/lib/copy";
import { useRef, useState, type FocusEvent, type FormEvent } from "react";
import { btn1, btn2 } from "@/components/ui";
import { CvCheckDemo } from "./CvCheckDemo";

const campo =
  "min-h-12 w-full rounded-control border border-control-border bg-surface px-3.5 text-[15px] text-ink placeholder:text-muted";
const enlace =
  "inline-flex min-h-11 items-center font-semibold text-accent underline decoration-accent/40 underline-offset-4 hover:decoration-accent disabled:cursor-not-allowed disabled:opacity-40";

/** Where to go once signed in: the page that sent you here, else the start page of your role. */
function destino(inicio?: string) {
  const next = new URLSearchParams(window.location.search).get("next");
  if (next && next.startsWith("/") && !next.startsWith("//")) return next;
  return inicio && inicio.startsWith("/") ? inicio : "/";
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
  const [escribiendo, setEscribiendo] = useState(false);
  const formulario = useRef<HTMLElement>(null);
  const registro = modo === "registro";

  async function enviar(ruta: string, cuerpo: unknown) {
    setError(null);
    setEntrando(true);
    try {
      const r = await fetch(ruta, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(cuerpo) });
      const d = (await r.json().catch(() => ({}))) as { error?: string; inicio?: string };
      if (!r.ok) throw new Error(d.error ?? `Error ${r.status}`);
      olvidar(); // a copy kept by this browser belongs to whoever used it before
      window.location.assign(destino(d.inicio)); // full load, so the header shows who is signed in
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

  function irAlFormulario() {
    const quieto = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setModo("entrar");
    formulario.current?.scrollIntoView({ behavior: quieto ? "auto" : "smooth", block: "center" });
    document.getElementById("login-correo")?.focus({ preventScroll: true });
  }

  // The demo stops while someone is in the form, so nothing moves next to what they type.
  const alSalir = (e: FocusEvent<HTMLFormElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setEscribiendo(false);
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-paper text-ink">
      <header className="sticky top-0 z-10 border-b border-rule bg-surface">
        <div className="mx-auto flex h-[60px] max-w-[1152px] items-center justify-between px-4 sm:px-7">
          <p className="text-[17px] font-bold tracking-[-0.01em]">Fast check</p>
          <button type="button" onClick={irAlFormulario} className={btn2}>
            Sign in
          </button>
        </div>
      </header>

      <main>
        <section className="mx-auto max-w-[1152px] px-4 pb-14 pt-12 sm:px-7 sm:pt-16">
          <div className="mx-auto max-w-[760px] text-center">
            <h1 className="text-[32px] font-bold leading-[1.08] tracking-[-0.03em] sm:text-[44px]" style={{ textWrap: "balance" }}>
              Know which CV lines hold up, and who can confirm the rest.
            </h1>
            <p className="mx-auto mt-4 max-w-[600px] text-[16px] leading-relaxed text-muted sm:text-[17px]" style={{ textWrap: "pretty" }}>
              We check the network and the web first, then ask employers and former colleagues, only with the candidate’s consent.
            </p>
          </div>
          <div className="mt-10 sm:mt-12">
            <CvCheckDemo enPausa={escribiendo} />
          </div>
        </section>

        <section ref={formulario} aria-labelledby="login-titulo" className="border-t border-rule bg-surface px-4 py-14 sm:px-7 sm:py-16">
          <div className="mx-auto w-full max-w-[400px]">
            <h2 id="login-titulo" className="text-[28px] font-bold leading-tight tracking-[-0.025em]">
              {registro ? "Create your account" : "Sign in"}
            </h2>
            <p className="mt-2 text-[15px] leading-relaxed text-muted">
              {registro ? "Your company gets its own space: only its members see its positions and candidates." : "Use the account your team gave you."}
            </p>

            <form onSubmit={alEnviar} onFocus={() => setEscribiendo(true)} onBlur={alSalir} noValidate className="mt-7 flex flex-col gap-4">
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
                <p role="alert" className="flex items-start gap-2.5 rounded-control bg-risk-tint px-3.5 py-2.5 text-[14px] text-risk">
                  <span aria-hidden className="mt-[5px] h-[9px] w-[9px] shrink-0 rounded-[1px] bg-risk" />
                  {error}
                </p>
              )}

              <button type="submit" disabled={entrando} className={`${btn1} mt-1 min-h-12 disabled:cursor-not-allowed`}>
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
                className={enlace}
              >
                {registro ? "Sign in" : "Create an account"}
              </button>
            </p>
          </div>
        </section>
      </main>

      <footer className="border-t border-rule px-4 py-6 sm:px-7">
        <p className="mx-auto max-w-[1152px] text-center text-[13px] leading-relaxed text-muted">
          Every finding cites its source. Employers and witnesses are only contacted with the candidate’s consent.
        </p>
      </footer>
    </div>
  );
}

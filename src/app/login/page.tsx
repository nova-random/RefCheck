"use client";
// Sign-in and sign-up, against Supabase Auth (src/lib/auth.ts). Signing up creates the person's company,
// with them as its first member; each company only ever sees its own positions. Each account carries its
// role, and signing in lands on that role's start page.
// The page covers the app header on purpose (fixed, full viewport) so it can have its own look without
// touching the shared layout. It is the front door of the live demo, split in two from 1024px: sign-in on
// the left third, and on the right two thirds what Fast check is, in two sentences and the flow scene
// (Escena). The logos of what it runs on and where CVs come from sit still in the footer (DESIGN.md §7, §11).
import { olvidar } from "@/lib/copy";
import { useEffect, useRef, useState, type FocusEvent, type FormEvent } from "react";
import { btn1 } from "@/components/ui";
import { Sello } from "@/components/Sidebar";
import { PlatformLogo } from "@/components/PlatformLogo";
import { Escena } from "./Escena";
import { useMovimiento } from "./movimiento";

const campo =
  "min-h-12 w-full rounded-control border border-control-border bg-surface px-3.5 text-[15px] text-ink placeholder:text-muted";
const enlace =
  "inline-flex min-h-11 items-center font-semibold text-accent underline decoration-accent/40 underline-offset-4 hover:decoration-accent disabled:cursor-not-allowed disabled:opacity-40";

// The footer's logos: what Fast check runs on, and where its postings and CVs come from.
const LOGOS = [
  {
    titulo: "Runs on",
    logos: [
      { id: "claude", nombre: "Claude" },
      { id: "elevenlabs", nombre: "ElevenLabs" },
      { id: "supabase", nombre: "Supabase" },
      { id: "nova", nombre: "Nova" },
      { id: "nextjs", nombre: "Next.js" },
    ],
  },
  {
    titulo: "Postings and CVs from",
    logos: [
      { id: "linkedin", nombre: "LinkedIn" },
      { id: "infojobs", nombre: "InfoJobs" },
      { id: "indeed", nombre: "Indeed" },
      { id: "greenhouse", nombre: "Greenhouse" },
      { id: "lever", nombre: "Lever" },
      { id: "ashby", nombre: "Ashby" },
      { id: "personio", nombre: "Personio" },
      { id: "workable", nombre: "Workable" },
    ],
  },
];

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
  const { quieto, oculta } = useMovimiento();
  const registro = modo === "registro";

  // No scrolling on a wide screen: the right-hand block is scaled to the height left between header and footer.
  const derecha = useRef<HTMLElement>(null);
  const contenido = useRef<HTMLDivElement>(null);
  const [escala, setEscala] = useState(1);
  useEffect(() => {
    const ajustar = () => {
      const caja = derecha.current;
      const dentro = contenido.current;
      if (!caja || !dentro) return;
      if (!window.matchMedia("(min-width: 1024px)").matches) return setEscala(1);
      // The block reflows as it scales (it gets relatively wider), so the size is searched, not computed:
      // the largest zoom at which the section doesn't overflow.
      const cabe = (z: number) => {
        dentro.style.zoom = String(z);
        return caja.scrollHeight <= caja.clientHeight + 1;
      };
      let nueva = 1;
      if (!cabe(1)) {
        let [menor, mayor] = [0.55, 1];
        for (let k = 0; k < 7; k++) {
          const medio = (menor + mayor) / 2;
          if (cabe(medio)) menor = medio;
          else mayor = medio;
        }
        nueva = Math.floor(menor * 100) / 100;
      }
      dentro.style.zoom = String(nueva);
      setEscala(nueva);
    };
    ajustar();
    const ro = new ResizeObserver(ajustar);
    if (derecha.current) ro.observe(derecha.current);
    window.addEventListener("resize", ajustar);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", ajustar);
    };
  }, []);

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

  // The animation stops while someone is in the form, so nothing moves next to what they type.
  const alSalir = (e: FocusEvent<HTMLFormElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setEscribiendo(false);
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-paper text-ink lg:flex lg:flex-col">
      <header className="sticky top-0 z-10 border-b border-rule bg-surface">
        <div className="flex h-[60px] items-center justify-between px-4 sm:px-7">
          <p className="flex items-center gap-2.5 text-[17px] font-bold tracking-[-0.02em]">
            <Sello />
            Fast check
          </p>
        </div>
      </header>

      <main className="lg:grid lg:min-h-0 lg:flex-1 lg:grid-cols-3">
        <section aria-labelledby="login-titulo" className="relative flex items-center overflow-hidden px-4 py-16 sm:px-7 lg:col-span-1 lg:py-6">
          <div className="relative mx-auto w-full max-w-[420px] rounded-panel border border-rule bg-surface px-6 py-8 shadow-soft sm:px-9 sm:py-10">
            <h2 id="login-titulo" className="text-[28px] font-bold leading-tight tracking-[-0.025em]">
              {registro ? "Create your account" : "Sign in"}
            </h2>
            {registro && (
              <p className="mt-2 text-[15px] leading-relaxed text-muted">Your company gets its own space: only its members see its positions and candidates.</p>
            )}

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

        <section ref={derecha} aria-labelledby="que-es" className="border-t border-rule bg-surface px-4 py-12 sm:px-7 lg:col-span-2 lg:flex lg:min-h-0 lg:flex-col lg:justify-center lg:overflow-hidden lg:border-l lg:border-t-0 lg:px-10 lg:py-5 xl:px-14">
          {/* On a wide screen the whole page fits the window: this block shrinks to the height that is left. */}
          <div ref={contenido} style={{ zoom: escala }}>
          <div className="max-w-[720px]">
            <h1 id="que-es" className="text-[30px] font-bold leading-[1.08] tracking-[-0.03em] sm:text-[40px]" style={{ textWrap: "balance" }}>
              Know which CV lines hold up, and who can confirm the rest.
            </h1>
            <p className="mt-4 text-[16px] leading-relaxed text-muted sm:text-[17px]" style={{ textWrap: "pretty" }}>
              Fast check reads every CV line by line and checks each claim against employer records, the web and people who worked with the candidate. You get one report
              per candidate, with a source for every line.
            </p>
          </div>
          <div className="mt-7">
            <p className="mb-3 text-[13px] text-muted">Sample run · fictional position and candidates</p>
            <Escena parado={escribiendo} quieto={quieto} oculta={oculta} />
          </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-rule bg-surface px-4 py-6 sm:px-7 lg:flex lg:shrink-0 lg:items-center lg:justify-between lg:gap-10 lg:px-10 lg:py-3">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:gap-12">
          {LOGOS.map((g) => (
            <div key={g.titulo}>
              <p className="text-[12px] text-muted">{g.titulo}</p>
              <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-2 lg:mt-1">
                {g.logos.map((l) => (
                  <li key={l.id} className="flex items-center gap-2 text-[13px] font-medium text-ink">
                    <PlatformLogo id={l.id} nombre={l.nombre} tam={18} />
                    {l.nombre}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <p className="mt-5 border-t border-rule pt-4 text-[13px] leading-relaxed text-muted lg:mt-0 lg:max-w-[340px] lg:border-0 lg:pt-0 lg:text-right">
          Every finding cites its source. Employers and witnesses are only contacted with the candidate’s consent.
        </p>
      </footer>
    </div>
  );
}

"use client";
// The page an AI assistant sends the recruiter to when it connects to RefCheck (OAuth). Signed in already
// (the proxy sends anyone else through /login and back here), they see which assistant is asking and what
// it gets, and allow it with one click. The assistant then reads their company's data through the MCP server.
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { LogoMcp } from "@/components/LogoMcp";
import { btn1, btn2, tarjeta, tMeta } from "@/components/ui";

const PUEDE = [
  "See your jobs and candidates, and how each CV checked out",
  "See who in the network could confirm a candidate's jobs",
  "Check CVs you give it, and add them to a job when you say so",
  "Create or import jobs when you ask it to",
];
const NO_PUEDE = "It can't delete or send anything, and it only sees your company.";

function Autorizar() {
  const q = useSearchParams();
  const [info, setInfo] = useState<{ nombre: string; empresa: string | null; persona: string | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState<"si" | "no" | null>(null);
  // After answering: the address to go back to, shown while the browser hands over (and as a link if it doesn't).
  const [hecho, setHecho] = useState<{ aprobado: boolean; vuelta: string } | null>(null);

  const peticion = {
    client_id: q.get("client_id") ?? "",
    redirect_uri: q.get("redirect_uri") ?? "",
    state: q.get("state") ?? undefined,
    code_challenge: q.get("code_challenge") ?? undefined,
    code_challenge_method: q.get("code_challenge_method") ?? undefined,
  };

  useEffect(() => {
    const p = new URLSearchParams({ client_id: peticion.client_id, redirect_uri: peticion.redirect_uri });
    fetch(`/api/oauth/authorize?${p}`)
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error ?? `Error ${r.status}`);
        setInfo(d);
      })
      .catch((e: Error) => setError(e.message));
  }, [peticion.client_id, peticion.redirect_uri]);

  async function responder(approve: boolean) {
    setEnviando(approve ? "si" : "no");
    try {
      const r = await fetch("/api/oauth/authorize", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...peticion, approve }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error ?? `Error ${r.status}`);
      setHecho({ aprobado: approve, vuelta: d.redirect });
      // A moment to read the confirmation, then back to the assistant.
      setTimeout(() => (window.location.href = d.redirect), 900);
    } catch (e) {
      setError((e as Error).message);
      setEnviando(null);
    }
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-paper px-4 py-10">
      <section aria-labelledby="titulo" className={`${tarjeta} flex w-full max-w-md flex-col gap-6 p-7`}>
        <div className="flex items-center gap-3 text-ink">
          <LogoMcp size={28} grosor={13} />
          <span className="text-[17px] font-semibold tracking-[-0.02em]">RefCheck</span>
        </div>

        {hecho && info ? (
          <div className="flex flex-col gap-4">
            {hecho.aprobado ? (
              <span aria-hidden className="flex h-11 w-11 items-center justify-center rounded-full bg-ok-tint text-ok">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m5 12.5 4.5 4.5L19 7.5" />
                </svg>
              </span>
            ) : null}
            <div className="flex flex-col gap-2" role="status">
              <h1 id="titulo" className="text-[22px] font-semibold leading-tight tracking-[-0.02em]">
                {hecho.aprobado ? `${info.nombre} is connected` : "Connection cancelled"}
              </h1>
              <p className="text-sm leading-relaxed text-muted">
                {hecho.aprobado
                  ? `Go back to ${info.nombre} and ask it about your jobs and candidates. You can close this tab.`
                  : `${info.nombre} won't see your RefCheck data. You can close this tab.`}
              </p>
            </div>
            {hecho.aprobado && (
              <div className="flex flex-col gap-1.5 border-t border-rule pt-4">
                <p className="text-[13px] font-semibold text-muted">Try asking</p>
                <p className="text-sm">&ldquo;Which candidates should I validate first this week, and why?&rdquo;</p>
              </div>
            )}
            <p className={tMeta}>
              Not taken back?{" "}
              <a href={hecho.vuelta} className="font-semibold text-accent underline underline-offset-2">
                Return to {info.nombre}
              </a>
            </p>
          </div>
        ) : error ? (
          <div className="flex flex-col gap-2">
            <h1 id="titulo" className="text-lg font-semibold">
              Couldn&apos;t connect
            </h1>
            <p className="text-sm text-risk">{error}</p>
          </div>
        ) : !info ? (
          <p id="titulo" className={tMeta}>
            Loading…
          </p>
        ) : (
          <>
            <div className="flex flex-col gap-2">
              <h1 id="titulo" className="text-[22px] font-semibold leading-tight tracking-[-0.02em]">
                Connect {info.nombre} to RefCheck
              </h1>
              <p className="text-sm text-muted">
                {info.persona ? `Signed in as ${info.persona}` : "Signed in"}
                {info.empresa ? ` · ${info.empresa}` : ""}
              </p>
            </div>
            <div className="flex flex-col gap-2">
              <p className="text-[13px] font-semibold text-muted">{info.nombre} will be able to</p>
              <ul className="flex flex-col gap-2">
                {PUEDE.map((x) => (
                  <li key={x} className="flex items-start gap-2.5 text-sm">
                    <span aria-hidden className="mt-[6px] h-[9px] w-[9px] shrink-0 rounded-full bg-ok" />
                    {x}
                  </li>
                ))}
              </ul>
              <p className="text-sm text-muted">{NO_PUEDE}</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <button type="button" className={btn1} disabled={!!enviando} onClick={() => responder(true)}>
                {enviando === "si" ? "Connecting…" : "Allow"}
              </button>
              <button type="button" className={btn2} disabled={!!enviando} onClick={() => responder(false)}>
                Cancel
              </button>
            </div>
            <p className={tMeta}>You can disconnect it any time in Connect AI.</p>
          </>
        )}
      </section>
    </main>
  );
}

export default function Pagina() {
  return (
    <Suspense>
      <Autorizar />
    </Suspense>
  );
}

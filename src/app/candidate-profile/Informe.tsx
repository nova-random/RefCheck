"use client";

// Verification report for one candidate, made to be printed (A4) and saved as PDF from the browser.
// It is mounted straight under <body> and hidden on screen; when printing, globals.css hides everything
// else, so "Export PDF" is just window.print() and it works wherever the profile itself renders,
// including the browser's own copy of a candidate on Vercel (FromBrowser).

import { useEffect, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { agruparPorApartado, criticaSinFuentes, guiaInforme } from "@/lib/informe";
import { type Check, counts, type Perfil, STATUS, type Status } from "./data";

const RIESGO: Record<NonNullable<Perfil["revision"]>["riesgo"], { label: string; cls: string }> = {
  low: { label: "Low", cls: "border-emerald-300 bg-emerald-50 text-emerald-900" },
  medium: { label: "Medium", cls: "border-amber-300 bg-amber-50 text-amber-900" },
  high: { label: "High", cls: "border-red-300 bg-red-50 text-red-900" },
};
const estados: Status[] = ["verified", "partial", "unverified", "false"];

const sinSuscripcion = () => () => {};
/** False during server rendering and hydration, true after: the portal needs document.body. */
const useMontado = () => useSyncExternalStore(sinSuscripcion, () => true, () => false);

/** The name the browser suggests for the PDF is the page title: set it while printing. */
function useTituloAlImprimir(titulo: string) {
  useEffect(() => {
    let anterior = document.title;
    const antes = () => {
      anterior = document.title;
      document.title = titulo;
    };
    const despues = () => {
      document.title = anterior;
    };
    window.addEventListener("beforeprint", antes);
    window.addEventListener("afterprint", despues);
    return () => {
      window.removeEventListener("beforeprint", antes);
      window.removeEventListener("afterprint", despues);
    };
  }, [titulo]);
}

export function Informe({ perfil, guia }: { perfil: Perfil; guia: string[] }) {
  const montado = useMontado();
  useTituloAlImprimir(`Verification report — ${perfil.candidate.name} — ${perfil.job.role}`);
  if (!montado) return null;
  return createPortal(<Documento perfil={perfil} guia={guia} />, document.body);
}

function Documento({ perfil, guia }: { perfil: Perfil; guia: string[] }) {
  const { candidate, job, checks, checkOrder, revision } = perfil;
  const c = counts(perfil);
  const grupos = agruparPorApartado(perfil);
  const { enGuia, resto } = guiaInforme(perfil, guia);
  const criticasSinFuentes = checkOrder.filter((id) => criticaSinFuentes(checks[id])).length;

  return (
    <div className="informe hidden bg-white font-sans text-[11pt] leading-snug text-zinc-900 print:block">
      <header className="border-b-2 border-zinc-900 pb-3">
        <p className="text-[9pt] font-semibold tracking-widest text-zinc-500 uppercase">CV verification report</p>
        <h1 className="mt-1 text-[20pt] leading-tight font-semibold">{candidate.name}</h1>
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5 text-[10pt]">
          <dt className="text-zinc-500">Position</dt>
          <dd>{job.role}</dd>
          <dt className="text-zinc-500">Company</dt>
          <dd>{job.company}</dd>
          <dt className="text-zinc-500">Verified on</dt>
          <dd>{candidate.checkedOn}</dd>
        </dl>
      </header>

      <section className="mt-5">
        <h2 className="evitar-corte-despues mb-1 text-[13pt] font-semibold">Summary</h2>
        <p className="text-[10pt] text-zinc-600">
          {checkOrder.length} claim{checkOrder.length === 1 ? "" : "s"} checked
          {criticasSinFuentes > 0 && (
            <>
              {" · "}
              <span className="font-semibold text-red-700">
                {criticasSinFuentes} critical claim{criticasSinFuentes === 1 ? "" : "s"} with no sources
              </span>
            </>
          )}
        </p>
        <div className="mt-2 grid grid-cols-4 gap-2">
          {estados.map((s) => (
            <div key={s} className={`rounded border px-3 py-2 ${STATUS[s].bg} ${STATUS[s].text} border-current/25`}>
              <div className="text-[18pt] leading-none font-semibold">{c[s]}</div>
              <div className="mt-1 text-[9pt] font-medium">
                {STATUS[s].icon} {STATUS[s].label}
              </div>
            </div>
          ))}
        </div>
        {revision && (
          <div className={`evitar-corte mt-3 rounded border px-3 py-2 text-[10pt] ${RIESGO[revision.riesgo].cls}`}>
            <div className="font-semibold">Embellishment risk: {RIESGO[revision.riesgo].label}</div>
            {revision.motivos.length > 0 && (
              <ul className="mt-1 list-disc pl-5">
                {revision.motivos.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            )}
            <div className="mt-1 text-[9pt] opacity-80">Up to {revision.tope} critical claims are checked in depth.</div>
          </div>
        )}
      </section>

      <section className="mt-6">
        <h2 className="evitar-corte-despues mb-1 text-[13pt] font-semibold">Claims</h2>
        {grupos.length === 0 && <p className="text-[10pt] text-zinc-500">No claims were checked.</p>}
        {grupos.map((g) => (
          <div key={g.item} className="mt-4">
            <h3 className="evitar-corte-despues border-b border-zinc-300 pb-0.5 text-[11pt] font-semibold">{g.label}</h3>
            {g.ids.map((id) => (
              <Linea key={id} check={checks[id]} />
            ))}
          </div>
        ))}
      </section>

      <section className="mt-6">
        <h2 className="evitar-corte-despues mb-1 text-[13pt] font-semibold">Interview guide</h2>
        {enGuia.length + resto.length === 0 && <p className="text-[10pt] text-zinc-500">Nothing left to ask: every claim is verified.</p>}
        {enGuia.length > 0 && (
          <>
            <h3 className="evitar-corte-despues mt-2 text-[10pt] font-semibold text-zinc-600">Questions in the guide</h3>
            <Preguntas ids={enGuia} perfil={perfil} />
          </>
        )}
        {resto.length > 0 && (
          <>
            <h3 className="evitar-corte-despues mt-3 text-[10pt] font-semibold text-zinc-600">Other open claims</h3>
            <Preguntas ids={resto} perfil={perfil} desde={enGuia.length} />
          </>
        )}
      </section>

      <footer className="mt-8 border-t border-zinc-300 pt-2 text-[8pt] text-zinc-500">
        {candidate.name} · {job.role} at {job.company} · CV verified on {candidate.checkedOn}
      </footer>
    </div>
  );
}

function Linea({ check }: { check: Check }) {
  const st = STATUS[check.status];
  const rojo = criticaSinFuentes(check);
  return (
    <article className={`evitar-corte mt-2 rounded border-l-4 px-3 py-2 ${rojo ? "border border-l-4 border-red-500 bg-red-50" : "border-zinc-200 border-l-zinc-300"}`}>
      <div className="flex items-start justify-between gap-3">
        <h4 className="text-[10.5pt] font-semibold">{check.label}</h4>
        <span className={`shrink-0 rounded-full border border-current/30 px-2 text-[9pt] font-medium ${st.bg} ${st.text}`}>
          {st.icon} {st.label}
        </span>
      </div>
      {check.critical && (
        <p className={`mt-1 text-[9pt] ${rojo ? "font-medium text-red-800" : "text-indigo-900"}`}>
          <span className={`mr-1 rounded px-1 text-[8pt] font-semibold tracking-wide text-white uppercase ${rojo ? "bg-red-600" : "bg-indigo-700"}`}>Critical</span>
          {check.critical}
          {rojo && " No source backs it: ask about it first."}
        </p>
      )}
      <div className="mt-1.5 grid grid-cols-2 gap-3 text-[9.5pt]">
        <div>
          <div className="text-[8pt] font-semibold tracking-wide text-zinc-500 uppercase">CV says</div>
          <div>“{check.claimed}”</div>
        </div>
        <div>
          <div className="text-[8pt] font-semibold tracking-wide text-zinc-500 uppercase">
            We found{check.confidence > 0 && <span className="font-normal normal-case"> · confidence {check.confidence}%</span>}
          </div>
          <div className={st.text}>{check.found ?? "No evidence either way."}</div>
        </div>
      </div>
      <div className="mt-1.5 text-[9pt]">
        <div className="text-[8pt] font-semibold tracking-wide text-zinc-500 uppercase">Evidence</div>
        {check.sources.length ? (
          <ul className="mt-0.5 space-y-0.5">
            {check.sources.map((s, i) => (
              <li key={i}>
                <span className="rounded bg-zinc-100 px-1 text-[8pt] font-medium text-zinc-600">{s.kind}</span> <span className="font-medium">{s.name}</span>
                {s.detail && <span className="text-zinc-600"> — {s.detail}</span>}
              </li>
            ))}
          </ul>
        ) : (
          <p className={rojo ? "font-semibold text-red-700" : "text-zinc-500"}>No sources.</p>
        )}
      </div>
    </article>
  );
}

function Preguntas({ ids, perfil, desde = 0 }: { ids: string[]; perfil: Perfil; desde?: number }) {
  const { checks, checkItem, itemLabel } = perfil;
  return (
    <ol className="mt-1 space-y-1.5 text-[10pt]">
      {ids.map((id, i) => {
        const ch = checks[id];
        return (
          <li key={id} className="evitar-corte flex gap-2">
            <span className="w-5 shrink-0 text-right font-semibold text-zinc-500">{desde + i + 1}.</span>
            <span>
              {ch.question}
              <span className="block text-[8.5pt] text-zinc-500">
                <span className={STATUS[ch.status].text}>
                  {STATUS[ch.status].icon} {STATUS[ch.status].label}
                </span>{" "}
                · {ch.label} · {itemLabel[checkItem[id]] ?? "Other"}
                {ch.critical && <span className="font-semibold text-red-700"> · Critical</span>}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

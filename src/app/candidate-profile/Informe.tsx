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
  low: { label: "Low", cls: "border-ok bg-ok-tint text-ok" },
  medium: { label: "Medium", cls: "border-review bg-review-tint text-review" },
  high: { label: "High", cls: "border-risk bg-risk-tint text-risk" },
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

/** `propias`: questions the recruiter wrote. `soloPreguntas`: print just the interview questions, on their own page. */
export function Informe({ perfil, guia, propias = [], soloPreguntas = false }: { perfil: Perfil; guia: string[]; propias?: string[]; soloPreguntas?: boolean }) {
  const montado = useMontado();
  useTituloAlImprimir(`${soloPreguntas ? "Interview questions" : "Verification report"}: ${perfil.candidate.name}, ${perfil.job.role}`);
  if (!montado) return null;
  return createPortal(soloPreguntas ? <HojaPreguntas perfil={perfil} guia={guia} propias={propias} /> : <Documento perfil={perfil} guia={guia} propias={propias} />, document.body);
}

/** The interview questions alone: the ones picked and the recruiter's own, with room to write under each. */
function HojaPreguntas({ perfil, guia, propias }: { perfil: Perfil; guia: string[]; propias: string[] }) {
  const { candidate, job, checks } = perfil;
  const { enGuia } = guiaInforme(perfil, guia);
  const preguntas = [...enGuia.map((id) => ({ texto: checks[id].question ?? "", sobre: checks[id].label })), ...propias.map((texto) => ({ texto, sobre: null as string | null }))];
  return (
    <div className="informe hidden bg-surface font-sans text-[11pt] leading-snug text-ink print:block">
      <header className="border-b-2 border-ink pb-3">
        <p className="text-[9pt] font-semibold text-muted">Interview questions</p>
        <h1 className="mt-1 text-[20pt] leading-tight font-semibold">{candidate.name}</h1>
        <p className="mt-1 text-[10pt] text-muted">
          {job.role} at {job.company}
        </p>
      </header>
      <ol className="mt-5 space-y-5">
        {preguntas.map((p, i) => (
          <li key={i} className="evitar-corte flex gap-3">
            <span className="w-6 shrink-0 text-right font-semibold text-muted">{i + 1}.</span>
            <span className="flex-1">
              <span className="font-semibold">{p.texto}</span>
              {p.sobre && <span className="block text-[8.5pt] text-muted">About: {p.sobre}</span>}
              <span className="mt-7 block border-b border-control-border" />
              <span className="mt-7 block border-b border-control-border" />
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Documento({ perfil, guia, propias }: { perfil: Perfil; guia: string[]; propias: string[] }) {
  const { candidate, job, checks, checkOrder, revision } = perfil;
  const c = counts(perfil);
  const grupos = agruparPorApartado(perfil);
  const { enGuia, resto } = guiaInforme(perfil, guia);
  const criticasSinFuentes = checkOrder.filter((id) => criticaSinFuentes(checks[id])).length;

  return (
    <div className="informe hidden bg-surface font-sans text-[11pt] leading-snug text-ink print:block">
      <header className="border-b-2 border-ink pb-3">
        <p className="text-[9pt] font-semibold text-muted">CV verification report</p>
        <h1 className="mt-1 text-[20pt] leading-tight font-semibold">{candidate.name}</h1>
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5 text-[10pt]">
          <dt className="text-muted">Position</dt>
          <dd>{job.role}</dd>
          <dt className="text-muted">Company</dt>
          <dd>{job.company}</dd>
          <dt className="text-muted">Verified on</dt>
          <dd>{candidate.checkedOn}</dd>
        </dl>
      </header>

      <section className="mt-5">
        <h2 className="evitar-corte-despues mb-1 text-[13pt] font-semibold">Summary</h2>
        <p className="text-[10pt] text-muted">
          {checkOrder.length} claim{checkOrder.length === 1 ? "" : "s"} checked
          {criticasSinFuentes > 0 && (
            <>
              {" · "}
              <span className="font-semibold text-risk">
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
        {grupos.length === 0 && <p className="text-[10pt] text-muted">No claims were checked.</p>}
        {grupos.map((g) => (
          <div key={g.item} className="mt-4">
            <h3 className="evitar-corte-despues border-b border-control-border pb-0.5 text-[11pt] font-semibold">{g.label}</h3>
            {g.ids.map((id) => (
              <Linea key={id} check={checks[id]} />
            ))}
          </div>
        ))}
      </section>

      <section className="mt-6">
        <h2 className="evitar-corte-despues mb-1 text-[13pt] font-semibold">Interview guide</h2>
        {enGuia.length + resto.length === 0 && <p className="text-[10pt] text-muted">Nothing left to ask: every claim is verified.</p>}
        {enGuia.length > 0 && (
          <>
            <h3 className="evitar-corte-despues mt-2 text-[10pt] font-semibold text-muted">Questions in the guide</h3>
            <Preguntas ids={enGuia} perfil={perfil} />
          </>
        )}
        {propias.length > 0 && (
          <>
            <h3 className="evitar-corte-despues mt-3 text-[10pt] font-semibold text-muted">Your own questions</h3>
            <ol className="mt-1 list-disc space-y-1 pl-9 text-[10pt]">
              {propias.map((q) => (
                <li key={q}>{q}</li>
              ))}
            </ol>
          </>
        )}
        {resto.length > 0 && (
          <>
            <h3 className="evitar-corte-despues mt-3 text-[10pt] font-semibold text-muted">Other open claims</h3>
            <Preguntas ids={resto} perfil={perfil} desde={enGuia.length} />
          </>
        )}
      </section>

      <footer className="mt-8 border-t border-control-border pt-2 text-[8pt] text-muted">
        {candidate.name} · {job.role} at {job.company} · CV verified on {candidate.checkedOn}
      </footer>
    </div>
  );
}

function Linea({ check }: { check: Check }) {
  const st = STATUS[check.status];
  const rojo = criticaSinFuentes(check);
  return (
    <article className={`evitar-corte mt-2 rounded-control border px-3 py-2 ${rojo ? "border-risk" : "border-rule"}`}>
      <div className="flex items-start justify-between gap-3">
        <h4 className="text-[10.5pt] font-semibold">{check.label}</h4>
        <span className={`shrink-0 text-[9pt] font-semibold ${st.text}`}>
          {st.icon} {st.label}
        </span>
      </div>
      {check.critical && (
        <p className={`mt-1 text-[9pt] ${rojo ? "font-medium text-risk" : "text-ink"}`}>
          <span className={`mr-1 text-[8pt] font-semibold ${rojo ? "text-risk" : "text-ink"}`}>Critical</span>
          {check.critical}
          {rojo && " No source backs it: ask about it first."}
        </p>
      )}
      <div className="mt-1.5 grid grid-cols-2 gap-3 text-[9.5pt]">
        <div>
          <div className="text-[8pt] font-semibold text-muted">CV says</div>
          <div>“{check.claimed}”</div>
        </div>
        <div>
          <div className="text-[8pt] font-semibold text-muted">
            We found{check.confidence > 0 && <span className="font-normal normal-case"> · confidence {check.confidence}%</span>}
          </div>
          <div className={st.text}>{check.found ?? "No evidence either way."}</div>
        </div>
      </div>
      <div className="mt-1.5 text-[9pt]">
        <div className="text-[8pt] font-semibold text-muted">Evidence</div>
        {check.sources.length ? (
          <ul className="mt-0.5 space-y-0.5">
            {check.sources.map((s, i) => (
              <li key={i}>
                <span className="rounded bg-none-tint px-1 text-[8pt] font-medium text-muted">{s.kind}</span> <span className="font-medium">{s.name}</span>
                {s.detail && <span className="text-muted">: {s.detail}</span>}
              </li>
            ))}
          </ul>
        ) : (
          <p className={rojo ? "font-semibold text-risk" : "text-muted"}>No sources.</p>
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
            <span className="w-5 shrink-0 text-right font-semibold text-muted">{desde + i + 1}.</span>
            <span>
              {ch.question}
              <span className="block text-[8.5pt] text-muted">
                <span className={STATUS[ch.status].text}>
                  {STATUS[ch.status].icon} {STATUS[ch.status].label}
                </span>{" "}
                · {ch.label} · {itemLabel[checkItem[id]] ?? "Other"}
                {ch.critical && <span className="font-semibold text-risk"> · Critical</span>}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

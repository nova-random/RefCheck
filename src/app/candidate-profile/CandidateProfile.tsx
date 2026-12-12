"use client";

// Candidate profile as the hiring company sees it once the CV has been verified. Takes a Perfil: the
// demo one at /candidate-profile, or a real candidate's from src/lib/profile.ts.
//   · The CV itself, with every checked phrase highlighted by status; click one to see how we checked it.
//   · A compact timeline of the career as claimed vs as verified, sticky under the header, with outside
//     events (e.g. "Model S production starts") pinned in time.
//   · Suggested interview questions next to each finding, collected into an interview guide drawer.

import { createContext, useContext, useEffect, useState } from "react";
import { btn1, btn2, Estado, Etiqueta, etiquetaSeccion, Marca, Miga as MigaRuta, num, tarjeta, tFila, tMeta, type Tono, tSeccion } from "@/components/ui";
import { type Check, counts, demo, type Perfil, type Seg, STATUS, type Status, statusOrder } from "./data";
import { Informe } from "./Informe";

const PerfilCtx = createContext<Perfil>(demo);
const usePerfil = () => useContext(PerfilCtx);

function byRisk(checks: Perfil["checks"]) {
  return (a: string, b: string) => statusOrder.indexOf(checks[a].status) - statusOrder.indexOf(checks[b].status);
}
const withQuestion = ({ checks, checkOrder }: Perfil) => checkOrder.filter((id) => checks[id].question).sort(byRisk(checks));
const RIESGO: Record<NonNullable<Perfil["revision"]>["riesgo"], { label: string; tono: Tono; caja: string }> = {
  low: { label: "Low", tono: "ok", caja: "bg-ok-tint" },
  medium: { label: "Medium", tono: "revisar", caja: "bg-review-tint" },
  high: { label: "High", tono: "riesgo", caja: "bg-risk-tint" },
};
const TONO: Record<Status, Tono> = { verified: "ok", partial: "revisar", unverified: "ninguno", false: "riesgo" };
const ORDEN_LEYENDA: Status[] = ["verified", "partial", "unverified", "false"];

type Mode = "all" | "issues" | "off";

function useGuide(initial: string[]) {
  const [picked, setPicked] = useState<string[]>(initial);
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  return { picked, toggle, has: (id: string) => picked.includes(id) };
}
type Guide = ReturnType<typeof useGuide>;

/** Breadcrumb back into the app, e.g. Positions › Backend › Rafael C. */
export interface Miga {
  href?: string;
  texto: string;
}

/** How far the reference check got, for the application's progress in the header. */
export type Referencias = "none" | "asked" | "replied";

export function CandidateProfile({ perfil = demo, migas, referencias = "none" }: { perfil?: Perfil; migas?: Miga[]; referencias?: Referencias }) {
  return (
    <PerfilCtx.Provider value={perfil}>
      <Profile migas={migas} referencias={referencias} />
    </PerfilCtx.Provider>
  );
}

function Profile({ migas, referencias }: { migas?: Miga[]; referencias: Referencias }) {
  const perfil = usePerfil();
  const { candidate, sections, checkItem, stages, guide: initialGuide } = perfil;
  const [sel, setSel] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("all");
  const [active, setActive] = useState<string | null>(null);
  const [drawer, setDrawer] = useState(false);
  const [ficha, setFicha] = useState(false);
  const guide = useGuide(initialGuide);

  // Every claim opens the same side sheet with how it was checked.
  const select = (id: string) => {
    setSel(id);
    setActive(checkItem[id]);
    setDrawer(false);
    setFicha(true);
  };
  const text = (segs: Seg[]) => <AnnotatedText segs={segs} mode={mode} sel={sel} onSelect={select} />;

  return (
    <div style={{ "--tl": "0px" } as React.CSSProperties}>
      <AppHeader migas={migas} referencias={referencias} />

      {/* The CV as written, marked phrase by phrase; the rest is folded, one click away. */}
      <main className="mx-auto flex max-w-4xl flex-col gap-3 px-4 pt-2 pb-6 sm:px-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <ModeToggle mode={mode} setMode={setMode} />
          <Legend />
        </div>
        <article className={`${tarjeta} px-5 py-8 leading-relaxed sm:px-12 sm:py-10`}>
          <h2 className="text-[26px] font-bold leading-tight tracking-[-0.02em]">{candidate.name}</h2>
          <p className={`mt-1 mb-5 ${tMeta}`}>{[candidate.location, candidate.email].filter(Boolean).join(" · ")}</p>
              <p id="cv-summary" className="text-[15px]">
                {text(candidate.headline)}
              </p>
              {sections.map((sec) => (
                <section key={sec.title} className="mt-7">
                  <h3 className={`mb-3 border-b border-rule pb-1 ${etiquetaSeccion}`}>{sec.title}</h3>
                  {sec.items.map((it) => (
                    <div key={it.id} id={`cv-${it.id}`} className={`-mx-3 mb-3 rounded-control px-3 py-2 transition-colors duration-[120ms] ${active === it.id ? "bg-accent-tint" : ""}`}>
                      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
                        <div className="text-[15px] font-semibold">
                          {text(it.heading)}
                          {it.sub.length > 0 && (
                            <span className="font-normal text-muted">
                              {", "}
                              {text(it.sub)}
                            </span>
                          )}
                        </div>
                        <div className={`shrink-0 ${num} text-[13px] text-muted`}>{text(it.dates)}</div>
                      </div>
                      {it.bullets.length > 0 && (
                        <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[15px]">
                          {it.bullets.map((b, i) => (
                            <li key={i}>{text(b)}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}
                </section>
              ))}
        </article>

        {perfil.revision && (
          <Pliegue titulo={`Embellishment risk: ${RIESGO[perfil.revision.riesgo].label}`} nota={`${perfil.revision.motivos.length} ${perfil.revision.motivos.length === 1 ? "reason" : "reasons"}`}>
            <ul className="list-disc space-y-1 px-5 pb-2 pl-10 text-sm">
              {perfil.revision.motivos.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
            <p className={`px-5 pb-5 ${tMeta}`}>
              Up to <span className={num}>{perfil.revision.tope}</span> critical claims are checked in depth.
            </p>
          </Pliegue>
        )}

        {perfil.requisitos && perfil.requisitos.length > 0 && (
          <Pliegue titulo="What the job asks for" nota={`${perfil.requisitos.filter((r) => r.status === "verified").length} of ${perfil.requisitos.length} confirmed`}>
            <ul className="divide-y divide-rule border-t border-rule">
              {perfil.requisitos.map((r) => (
                <li key={r.texto} className="flex items-start gap-2.5 px-5 py-3 text-sm">
                  <Marca tono={TONO[r.status]} className="mt-[6px] h-[9px] w-[9px]" />
                  <span className="flex-1">
                    <span className="font-semibold">{r.texto}</span>
                    {!r.critico && <span className="text-muted"> · nice-to-have</span>}
                    <span className="block text-[13px] text-muted">
                      {r.estado}: {r.motivo}
                    </span>
                    {r.quien && <span className="block text-[13px]">{r.quien}</span>}
                  </span>
                </li>
              ))}
            </ul>
          </Pliegue>
        )}

        <Pliegue titulo="Career timeline" nota={`${stages.length} ${stages.length === 1 ? "job" : "jobs"}, as claimed and as verified`}>
          <div className="overflow-x-auto border-t border-rule px-3 pb-3">
            <div className="min-w-[760px]">
              <Timeline active={active} onStage={setActive} onEvent={select} />
            </div>
          </div>
        </Pliegue>
      </main>

      <FichaClaim id={ficha ? sel : null} cerrar={() => setFicha(false)} guide={guide} />
      <GuideDrawer guide={guide} open={drawer} setOpen={setDrawer} onOpen={select} />
      <Informe perfil={perfil} guia={guide.picked} />
    </div>
  );
}

/** A folded section: its title and a short note; the content opens in place. */
function Pliegue({ titulo, nota, children }: { titulo: string; nota?: string; children: React.ReactNode }) {
  return (
    <details className={`group ${tarjeta} overflow-hidden`}>
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-5 text-[15px] font-semibold text-ink [&::-webkit-details-marker]:hidden">
        <span className="flex-1">
          {titulo}
          {nota && <span className="ml-2 text-sm font-normal text-muted">{nota}</span>}
        </span>
        <svg aria-hidden width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-muted transition-transform group-open:rotate-180">
          <path d="m4 6 4 4 4-4" />
        </svg>
      </summary>
      {children}
    </details>
  );
}

/** The side sheet of one claim: what the CV says, what we found and where, and the question to ask. */
function FichaClaim({ id, cerrar, guide }: { id: string | null; cerrar: () => void; guide: Guide }) {
  const { checks } = usePerfil();
  const open = !!id;
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && cerrar();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, cerrar]);
  return (
    <>
      <div className={`fixed inset-0 z-40 bg-ink/20 ${open ? "" : "pointer-events-none hidden"}`} onClick={cerrar} />
      <section role="dialog" aria-label="How this claim was checked" inert={!open} className={`fixed top-0 right-0 z-50 flex h-full w-full max-w-md flex-col border-l border-rule bg-surface shadow-[0_1px_2px_rgba(17,19,22,0.18)] ${open ? "" : "hidden"}`}>
        <div className="flex items-center justify-between border-b border-rule px-5 py-3">
          <h2 className={tSeccion}>How we checked it</h2>
          <button onClick={cerrar} aria-label="Close" className="inline-flex h-11 w-11 items-center justify-center rounded-control text-muted transition-colors duration-[120ms] hover:bg-none-tint hover:text-ink">
            ✕
          </button>
        </div>
        {id && (
          <div className="flex-1 overflow-y-auto p-5">
            <HowWeChecked check={checks[id]} />
            <AskRow id={id} guide={guide} />
          </div>
        )}
      </section>
    </>
  );
}

/* header */

function AppHeader({ migas, referencias }: { migas?: Miga[]; referencias: Referencias }) {
  const perfil = usePerfil();
  const { job, candidate, revision } = perfil;
  const n = counts(perfil);
  const total = n.verified + n.partial + n.unverified + n.false;
  // Where the application stands: each step is done, current or still ahead. References come after the
  // CV check and only if the recruiter asks for them, so until then that step is optional, not pending.
  const pasos = [
    { texto: "Applied", nota: job.appliedOn, hecho: true },
    { texto: "CV checked", nota: `${n.verified} of ${total} verified`, hecho: total > 0 },
    referencias === "none"
      ? { texto: "References", nota: "Optional, if you want them", hecho: false, opcional: true }
      : { texto: "References", nota: referencias === "replied" ? "Answers in" : "Asked, waiting", hecho: referencias === "replied" },
    { texto: "Your decision", nota: "Interview, or not", hecho: false, opcional: true },
  ];
  const actual = pasos.findIndex((p) => !p.hecho && !("opcional" in p));
  const titular =
    n.false > 0
      ? `${n.false} ${n.false === 1 ? "claim doesn't" : "claims don't"} hold up`
      : n.partial + n.unverified > 0
        ? `${n.partial + n.unverified} ${n.partial + n.unverified === 1 ? "claim still needs" : "claims still need"} confirming`
        : "Everything on this CV checks out";
  const tono = n.false > 0 ? "text-risk" : n.partial + n.unverified > 0 ? "text-review" : "text-ok";
  return (
    <header>
      <div className="mx-auto max-w-4xl px-4 pt-5 sm:px-7">
        {migas ? (
          <MigaRuta pasos={migas} />
        ) : (
          <p className={tMeta}>
            <span className="font-semibold text-ink">{job.company}</span> · Hiring / {job.role} / {candidate.name}
          </p>
        )}
      </div>

      <div className="mx-auto flex max-w-4xl flex-wrap items-center gap-x-5 gap-y-4 px-4 pt-3 sm:px-7">
        <span aria-hidden className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-none-tint text-xl font-bold text-ink">
          {candidate.initials}
        </span>
        <div className="min-w-0 grow basis-72">
          <h1 className="text-[34px] font-bold leading-tight tracking-[-0.03em]">{candidate.name}</h1>
          <p className="mt-0.5 text-[15px] text-muted">
            Applied for <b className="font-semibold text-ink">{job.role}</b>
            {candidate.location && ` · ${candidate.location}`}
          </p>
        </div>
        <button type="button" onClick={() => window.print()} title="Print the verification report, or save it as PDF" className={btn2}>
          Export PDF
        </button>
      </div>

      {/* The application as a pipeline: each stage an arrow, filled once it is done. */}
      <section aria-label="Application status" className="mx-auto max-w-4xl px-4 pt-6 pb-4 sm:px-7">
        <ol className="flex flex-col gap-1 sm:flex-row sm:gap-0">
          {pasos.map((p, k) => {
            const estado = p.hecho ? "hecho" : k === actual ? "actual" : "futuro";
            const forma =
              k === 0
                ? "sm:[clip-path:polygon(0_0,calc(100%-18px)_0,100%_50%,calc(100%-18px)_100%,0_100%)]"
                : k === pasos.length - 1
                  ? "sm:[clip-path:polygon(0_0,100%_0,100%_100%,0_100%,18px_50%)]"
                  : "sm:[clip-path:polygon(0_0,calc(100%-18px)_0,100%_50%,calc(100%-18px)_100%,0_100%,18px_50%)]";
            return (
              <li
                key={p.texto}
                aria-current={estado === "actual" ? "step" : undefined}
                className={`flex min-h-[76px] flex-1 flex-col justify-center rounded-control px-5 py-3 sm:rounded-none sm:first:rounded-l-panel sm:last:rounded-r-panel ${k > 0 ? "sm:-ml-2.5 sm:pl-9" : ""} ${forma} ${
                  estado === "hecho" ? "bg-accent text-white" : estado === "actual" ? "bg-accent-tint text-ink" : "bg-none-tint text-muted"
                }`}
              >
                <span className="flex items-center gap-1.5 text-sm font-bold">
                  {estado === "hecho" && (
                    <svg aria-hidden width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M4 8.4l2.6 2.6L12 5.3" />
                    </svg>
                  )}
                  {p.texto}
                </span>
                <span className={`mt-0.5 text-[13px] ${estado === "hecho" ? "text-white/80" : "text-muted"}`}>{p.nota}</span>
              </li>
            );
          })}
        </ol>
        <p className="mt-4 text-[15px] text-muted">
          <span className={`font-bold ${tono}`}>{titular}.</span> {n.verified} of {total} claims verified{revision ? ` · embellishment risk ${revision.riesgo}` : ""}. Click any marked phrase in the CV to see how it was checked.
        </p>
      </section>
    </header>
  );
}

/* timeline */

function Timeline({ active, onStage, onEvent }: { active: string | null; onStage: (id: string) => void; onEvent: (checkId: string) => void }) {
  const { events, checks, stages, checkOrder, checkItem } = usePerfil();
  // The span of the career (and its events), with a little room on both sides.
  const years = [...stages.flatMap((s) => [...s.claimed, ...(s.found ?? [])]), ...events.map((e) => e.at)];
  const T0 = Math.floor(Math.min(...years, 2025));
  const T1 = Math.max(...years, 2026.95) + 0.25;
  const pct = (y: number) => ((y - T0) / (T1 - T0)) * 100;
  const step = T1 - T0 > 24 ? 4 : 2;
  return (
    <div className="flex items-start gap-4">
      <div className="relative mt-6 ml-36 flex-1">
        {events.map((e) => {
          const bad = checks[e.check].status === "false";
          return (
            <button
              key={`${e.check}-${e.at}`}
              onClick={() => onEvent(e.check)}
              title={checks[e.check].label}
              className="absolute -top-6 bottom-0 z-10 -translate-x-1/2"
              style={{ left: `${pct(e.at)}%` }}
            >
              <span
                className={`absolute top-0 left-1/2 -translate-x-1/2 rounded-[3px] border bg-surface px-1.5 py-0.5 text-[11px] whitespace-nowrap transition-colors duration-[120ms] hover:bg-none-tint ${bad ? "border-risk font-semibold text-risk" : "border-rule text-muted"}`}
              >
                {e.label}
              </span>
              <span className={`absolute top-5 bottom-0 left-1/2 w-px ${bad ? "bg-risk" : "bg-rule"}`} />
            </button>
          );
        })}
        {[...stages].reverse().map((s) => {
          const on = active === s.id;
          return (
            <button key={s.id} onClick={() => onStage(s.id)} className={`relative block h-8 w-full rounded-control text-left transition-colors duration-[120ms] ${on ? "bg-accent-tint" : "hover:bg-none-tint"}`}>
              <span className="absolute top-1/2 -left-36 w-32 -translate-y-1/2 truncate text-xs" title={s.label}>
                <span className={on ? "font-semibold text-ink" : "font-medium"}>{s.label}</span>
              </span>
              <span className="absolute top-1.5 h-5 rounded-[2px] border-2 border-dashed border-control-border" style={{ left: `${pct(s.claimed[0])}%`, width: `${pct(s.claimed[1]) - pct(s.claimed[0])}%` }} />
              {s.found && s.found[0] > s.claimed[0] && (
                <span className="absolute top-2 h-4 rounded-l-[2px] bg-review" style={{ left: `${pct(s.claimed[0])}%`, width: `${pct(s.found[0]) - pct(s.claimed[0])}%` }} />
              )}
              {s.found && <span className="absolute top-2 h-4 rounded-[2px] bg-ok" style={{ left: `${pct(s.found[0])}%`, width: `${pct(s.found[1]) - pct(s.found[0])}%` }} />}
              <span className="absolute top-2 flex h-4 items-center gap-0.5 pl-1.5" style={{ left: `${pct(s.found ? s.found[0] : s.claimed[0])}%` }}>
                {checkOrder
                  .filter((id) => checkItem[id] === s.id)
                  .map((id) => (
                    <span key={id} className={`h-2 w-2 rounded-[1px] ring-2 ring-surface ${STATUS[checks[id].status].bar}`} title={`${checks[id].label}: ${STATUS[checks[id].status].label}`} />
                  ))}
              </span>
            </button>
          );
        })}
        <div className={`relative mt-1 h-4 border-t border-rule text-[11px] text-muted ${num}`}>
          {Array.from({ length: Math.ceil(T1 - T0) }, (_, i) => T0 + i)
            .filter((y) => y % step === 1)
            .map((y) => (
              <span key={y} className="absolute -translate-x-1/2 pt-0.5" style={{ left: `${pct(y)}%` }}>
                {y}
              </span>
            ))}
        </div>
      </div>
      <div className="mt-6 w-28 shrink-0 space-y-1 text-[11px] text-muted">
        <div className="flex items-center gap-1.5">
          <span className="h-2.5 w-5 rounded-[2px] border-2 border-dashed border-control-border" /> As claimed
        </div>
        <div className="flex items-center gap-1.5">
          <span className="h-2.5 w-5 rounded-[2px] bg-ok" /> Verified
        </div>
        <div className="flex items-center gap-1.5">
          <span className="h-2.5 w-5 rounded-[2px] bg-review" /> Not verified
        </div>
      </div>
    </div>
  );
}

/* CV */

function AnnotatedText({ segs, mode, sel, onSelect }: { segs: Seg[]; mode: Mode; sel: string | null; onSelect: (id: string) => void }) {
  const { checks } = usePerfil();
  return (
    <>
      {segs.map((s, i) => {
        if (!s.c) return <span key={i}>{s.t}</span>;
        const ch = checks[s.c];
        const show = mode === "all" || (mode === "issues" && ch.status !== "verified");
        if (!show) return <span key={i}>{s.t}</span>;
        const st = STATUS[ch.status];
        const id = s.c;
        return (
          <button
            key={i}
            onClick={() => onSelect(id)}
            aria-label={`${s.t}: ${st.label}. Show how we checked.`}
            className={`rounded-[2px] px-0.5 text-left underline decoration-2 underline-offset-4 transition-colors duration-[120ms] ${st.mark} ${sel === id ? "bg-accent-tint" : "hover:bg-none-tint"}`}
          >
            {s.t}
            <sup className={`ml-0.5 font-bold ${st.text}`}>{st.icon}</sup>
          </button>
        );
      })}
    </>
  );
}

function ModeToggle({ mode, setMode }: { mode: Mode; setMode: (m: Mode) => void }) {
  return (
    <div className="inline-flex overflow-hidden rounded-control border border-rule bg-surface text-[13px]">
      {(["all", "issues", "off"] as const).map((m) => (
        <button
          key={m}
          onClick={() => setMode(m)}
          aria-pressed={mode === m}
          className={`min-h-11 px-3 transition-colors duration-[120ms] ${mode === m ? "bg-ink font-semibold text-white" : "font-medium text-muted hover:bg-none-tint hover:text-ink"}`}
        >
          {m === "all" ? "All checks" : m === "issues" ? "Only issues" : "Original CV"}
        </button>
      ))}
    </div>
  );
}

function Legend() {
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[13px] text-muted">
      {ORDEN_LEYENDA.map((s) => (
        <span key={s} className="flex items-center gap-1">
          <span className={`px-0.5 text-ink underline decoration-2 underline-offset-2 ${STATUS[s].mark}`}>abc</span> {STATUS[s].label}
        </span>
      ))}
    </div>
  );
}

/* side panel */

function HowWeChecked({ check }: { check: Check }) {
  return (
    <div className="space-y-4 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className={tFila}>{check.label}</h3>
        <Estado tono={TONO[check.status]}>
          <span aria-hidden>{STATUS[check.status].icon}</span> {STATUS[check.status].label}
        </Estado>
      </div>
      {check.critical && (
        <div className={`rounded-control px-3.5 py-2.5 text-[13px] ${check.status === "unverified" ? "bg-risk-tint text-risk" : "bg-none-tint text-ink"}`}>
          <span className="font-semibold">Critical for this role.</span> {check.critical}
          {check.status === "unverified" && " No source could confirm it: ask about it first in the interview."}
        </div>
      )}
      <div className="grid grid-cols-2 gap-4 border-y border-rule py-3">
        <div>
          <div className={`mb-1 ${etiquetaSeccion}`}>CV says</div>
          <div>“{check.claimed}”</div>
        </div>
        <div>
          <div className={`mb-1 ${etiquetaSeccion}`}>We found</div>
          <div className={STATUS[check.status].text}>{check.found ?? "No evidence either way."}</div>
        </div>
      </div>
      <div>
        <div className={`mb-1 flex items-center justify-between ${etiquetaSeccion}`}>
          <span>How we checked</span>
          {check.confidence > 0 && (
            <span className="font-normal">
              confidence <span className={num}>{check.confidence}%</span>
            </span>
          )}
        </div>
        <ol className="space-y-1.5">
          {check.method.map((m, i) => (
            <li key={i} className="flex gap-2">
              <span className={`w-4 shrink-0 text-[13px] text-muted ${num}`}>{i + 1}</span>
              <span>{m}</span>
            </li>
          ))}
        </ol>
      </div>
      {check.sources.length > 0 && (
        <div>
          <div className={`mb-1 ${etiquetaSeccion}`}>Sources</div>
          <ul className="divide-y divide-rule border-y border-rule">
            {check.sources.map((s, i) => (
              <li key={i} className="py-2">
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <span className="font-semibold">{s.name}</span>
                  <Etiqueta>{s.kind}</Etiqueta>
                </div>
                <div className={tMeta}>{s.detail}</div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/* interview guide */

function AskRow({ id, guide }: { id: string; guide: Guide }) {
  const { checks } = usePerfil();
  const q = checks[id].question;
  if (!q) return null;
  const on = guide.has(id);
  return (
    <div className="mt-2 flex items-start gap-2 border-t border-dashed border-rule pt-2 text-[13px]">
      <span className="flex-1 pt-1">
        <span className="font-semibold">Ask: </span>
        {q}
      </span>
      <button
        onClick={() => guide.toggle(id)}
        aria-pressed={on}
        aria-label={on ? "Remove from interview guide" : "Add to interview guide"}
        title={on ? "In your interview guide. Click to remove" : "Add to interview guide"}
        className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-control text-base font-semibold transition-colors duration-[120ms] ${on ? "bg-accent text-white hover:bg-accent-hover" : "border border-control-border bg-surface text-ink hover:bg-none-tint"}`}
      >
        {on ? "✓" : "+"}
      </button>
    </div>
  );
}

function GuideDrawer({ guide, open, setOpen, onOpen }: { guide: Guide; open: boolean; setOpen: (o: boolean) => void; onOpen: (id: string) => void }) {
  const perfil = usePerfil();
  const { candidate, job, checks, checkItem, itemLabel } = perfil;
  const [copied, setCopied] = useState(false);
  const inGuide = withQuestion(perfil).filter(guide.has);
  const rest = withQuestion(perfil).filter((id) => !guide.has(id));

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, setOpen]);

  async function copy() {
    const body = [`Interview guide: ${candidate.name}, ${job.role}`, "", ...inGuide.map((id, i) => `${i + 1}. ${checks[id].question}`)].join("\n");
    await navigator.clipboard.writeText(body);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <>
      <button onClick={() => setOpen(true)} className={`${btn1} fixed right-5 bottom-5 z-30 shadow-[0_1px_2px_rgba(17,19,22,0.18)]`}>
        Interview guide <span className={`${num} font-medium`}>{inGuide.length}</span>
      </button>

      <div className={`fixed inset-0 z-40 bg-ink/20 ${open ? "" : "pointer-events-none hidden"}`} onClick={() => setOpen(false)} />
      <section
        role="dialog"
        aria-label="Interview guide"
        inert={!open}
        className={`fixed top-0 right-0 z-50 flex h-full w-full max-w-md flex-col border-l border-rule bg-surface shadow-[0_1px_2px_rgba(17,19,22,0.18)] ${open ? "" : "hidden"}`}
      >
        <div className="flex items-center justify-between border-b border-rule px-5 py-4">
          <div>
            <h2 className={tSeccion}>Interview guide</h2>
            <p className={tMeta}>
              {candidate.name} · {job.role}
            </p>
          </div>
          <button onClick={() => setOpen(false)} className="inline-flex h-11 w-11 items-center justify-center rounded-control text-muted transition-colors duration-[120ms] hover:bg-none-tint hover:text-ink" aria-label="Close">
            ✕
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-4 text-sm">
          <div>
            <div className={`mb-1.5 ${etiquetaSeccion}`}>
              In your guide · <span className={num}>{inGuide.length}</span>
            </div>
            {inGuide.length === 0 && <p className="text-muted">Nothing yet. Add questions from the suggestions below, or from any finding.</p>}
            <ol className="divide-y divide-rule border-y border-rule">
              {inGuide.map((id, i) => (
                <li key={id} className="flex gap-2 py-2.5">
                  <span className={`pt-0.5 text-muted ${num}`}>{i + 1}.</span>
                  <button onClick={() => onOpen(id)} className="flex-1 rounded-[2px] text-left hover:underline">
                    {checks[id].question}
                    <span className="mt-0.5 flex items-center gap-1.5 text-[12px] text-muted">
                      <Marca tono={TONO[checks[id].status]} className="h-2 w-2" /> {checks[id].label} · {itemLabel[checkItem[id]]}
                    </span>
                  </button>
                  <button onClick={() => guide.toggle(id)} className="inline-flex h-11 w-11 shrink-0 items-center justify-center self-start rounded-control text-muted transition-colors duration-[120ms] hover:bg-none-tint hover:text-ink" aria-label="Remove from guide">
                    ✕
                  </button>
                </li>
              ))}
            </ol>
          </div>
          {rest.length > 0 && (
            <div>
              <div className={`mb-1.5 ${etiquetaSeccion}`}>
                Suggested · <span className={num}>{rest.length}</span>
              </div>
              <ul className="divide-y divide-rule border-y border-rule">
                {rest.map((id) => (
                  <li key={id} className="flex items-start gap-2 py-2">
                    <Marca tono={TONO[checks[id].status]} className="mt-[7px] h-[9px] w-[9px]" />
                    <button onClick={() => onOpen(id)} className="flex-1 rounded-[2px] pt-0.5 text-left text-muted hover:text-ink">
                      {checks[id].question}
                    </button>
                    <button onClick={() => guide.toggle(id)} className={`${btn2} shrink-0 px-3`}>
                      + Add
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="border-t border-rule p-4">
          <button onClick={copy} disabled={inGuide.length === 0} className={`${btn1} w-full`}>
            {copied ? "✓ Copied to clipboard" : `Copy ${inGuide.length} question${inGuide.length === 1 ? "" : "s"}`}
          </button>
        </div>
      </section>
    </>
  );
}

/* small bits */



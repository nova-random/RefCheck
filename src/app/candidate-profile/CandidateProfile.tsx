"use client";

// Candidate profile as the hiring company sees it once the CV has been verified. Takes a Perfil: the
// demo one at /candidate-profile, or a real candidate's from src/lib/profile.ts.
//   · The CV itself, with every checked phrase highlighted by status; click one to see how we checked it.
//   · A compact timeline of the career as claimed vs as verified, sticky under the header, with outside
//     events (e.g. "Model S production starts") pinned in time.
//   · Suggested interview questions next to each finding, collected into an interview guide drawer.

import { createContext, useContext, useEffect, useState } from "react";
import { btn1, btn2, enlace, Estado, Etiqueta, etiquetaSeccion, Marca, Miga as MigaRuta, num, tarjeta, tFila, tMeta, type Tono, tSeccion, tTitulo } from "@/components/ui";
import { type Check, counts, demo, type Perfil, type Seg, STATUS, type Status, statusOrder } from "./data";
import { Informe } from "./Informe";

const PerfilCtx = createContext<Perfil>(demo);
const usePerfil = () => useContext(PerfilCtx);

function byRisk(checks: Perfil["checks"]) {
  return (a: string, b: string) => statusOrder.indexOf(checks[a].status) - statusOrder.indexOf(checks[b].status);
}
const withQuestion = ({ checks, checkOrder }: Perfil) => checkOrder.filter((id) => checks[id].question).sort(byRisk(checks));
// Critical claims first (a critical claim with no sources is the first thing to look at), then by risk.
const issueIds = ({ checks, checkOrder }: Perfil) =>
  checkOrder
    .filter((id) => checks[id].status !== "verified")
    .sort((a, b) => Number(!!checks[b].critical) - Number(!!checks[a].critical) || byRisk(checks)(a, b));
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

function scrollToItem(item: string) {
  document.getElementById(`cv-${item}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
}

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
  const { candidate, sections, checks, checkItem, stages, guide: initialGuide } = perfil;
  const [sel, setSel] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("all");
  const [tab, setTab] = useState<"overview" | "evidence">("overview");
  const [active, setActive] = useState<string | null>(null);
  const [drawer, setDrawer] = useState(false);
  const guide = useGuide(initialGuide);

  const select = (id: string) => {
    setSel(id);
    setTab("evidence");
    setActive(checkItem[id]);
  };
  const open = (id: string) => {
    select(id);
    setDrawer(false);
    scrollToItem(checkItem[id]);
  };
  const text = (segs: Seg[]) => <AnnotatedText segs={segs} mode={mode} sel={sel} onSelect={select} />;

  return (
    // The timeline is sticky and grows with the number of stages: the side panel and scroll targets sit below it.
    <div className="pb-24" style={{ "--tl": "0px" } as React.CSSProperties}>
      <AppHeader migas={migas} referencias={referencias} />

      {/* The career timeline stays folded: the header already says where the application stands. */}
      <details className="group border-b border-rule bg-surface px-4 sm:px-7">
        <summary className="mx-auto flex min-h-12 max-w-7xl list-none items-center gap-2 text-sm font-semibold text-ink [&::-webkit-details-marker]:hidden">
          <svg aria-hidden width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="text-muted transition-transform group-open:rotate-90">
            <path d="m6 4 4 4-4 4" />
          </svg>
          Career timeline
          <span className="font-normal text-muted">
            {stages.length} {stages.length === 1 ? "job" : "jobs"}, as claimed and as verified
          </span>
        </summary>
        <div className="mx-auto max-w-7xl min-w-[760px] overflow-x-auto pb-3">
          <Timeline
            active={active}
            onStage={(id) => {
              setActive(id);
              scrollToItem(id);
            }}
            onEvent={open}
          />
        </div>
      </details>

      <main className="mx-auto grid max-w-7xl gap-6 px-4 py-6 sm:px-7 lg:grid-cols-[1fr_400px]">
        <div className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <ModeToggle mode={mode} setMode={setMode} />
            <Legend />
          </div>
          <article className={`${tarjeta} px-5 py-8 leading-relaxed sm:px-14 sm:py-12`}>
            <h2 className="text-[28px] font-bold leading-tight tracking-[-0.02em]">{candidate.name}</h2>
            <p className={`mt-1 ${tMeta}`}>{[candidate.location, candidate.email].filter(Boolean).join(" · ")}</p>
            <p id="cv-summary" className="mt-5 scroll-mt-[calc(var(--tl)+40px)] text-[15px]">
              {text(candidate.headline)}
            </p>
            {sections.map((sec) => (
              <section key={sec.title} className="mt-8">
                <h3 className={`mb-3 border-b border-rule pb-1 ${etiquetaSeccion}`}>{sec.title}</h3>
                {sec.items.map((it) => (
                  <div key={it.id} id={`cv-${it.id}`} className={`-mx-3 mb-3 scroll-mt-[calc(var(--tl)+40px)] rounded-control px-3 py-2 transition-colors duration-[120ms] ${active === it.id ? "bg-accent-tint" : ""}`}>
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
        </div>

        <aside className={`${tarjeta} h-fit lg:sticky lg:top-[var(--tl)] lg:max-h-[calc(100vh-var(--tl)-20px)] lg:overflow-y-auto`}>
          <div className="sticky top-0 z-10 flex border-b border-rule bg-surface px-2 text-sm" role="tablist">
            {(
              [
                ["overview", "Overview"],
                ["evidence", "Evidence"],
              ] as const
            ).map(([k, l]) => (
              <button
                key={k}
                role="tab"
                aria-selected={tab === k}
                onClick={() => setTab(k)}
                className={`-mb-px min-h-11 flex-1 border-b-2 px-3 transition-colors duration-[120ms] ${tab === k ? "border-ink font-semibold text-ink" : "border-transparent font-medium text-muted hover:text-ink"}`}
              >
                {l}
              </button>
            ))}
          </div>
          <div className="p-5">
            {tab === "overview" ? (
              <Overview guide={guide} onOpen={open} />
            ) : sel ? (
              <div>
                <button onClick={() => setTab("overview")} className={`${enlace} mb-2 min-h-9`}>
                  ← Back to overview
                </button>
                <HowWeChecked check={checks[sel]} />
                <AskRow id={sel} guide={guide} />
              </div>
            ) : (
              <p className="text-sm text-muted">Click a highlighted phrase in the CV, a stage, or a marker on the timeline to see how we checked it.</p>
            )}
          </div>
        </aside>
      </main>

      <GuideDrawer guide={guide} open={drawer} setOpen={setDrawer} onOpen={open} />
      <Informe perfil={perfil} guia={guide.picked} />
    </div>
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
    { texto: "CV checked", nota: candidate.checkedOn, hecho: total > 0 },
    referencias === "none"
      ? { texto: "References", nota: "Optional, if you want them", hecho: false, opcional: true }
      : { texto: "References", nota: referencias === "replied" ? "Answers in" : "Asked, waiting", hecho: referencias === "replied" },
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
    <header className="bg-surface">
      <div className="mx-auto max-w-7xl px-4 pt-5 sm:px-7">
        {migas ? (
          <MigaRuta pasos={migas} />
        ) : (
          <p className={tMeta}>
            <span className="font-semibold text-ink">{job.company}</span> · Hiring / {job.role} / {candidate.name}
          </p>
        )}
      </div>

      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-5 gap-y-4 px-4 pt-3 sm:px-7">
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

      <div className="mx-auto grid max-w-7xl gap-4 px-4 pt-6 pb-6 sm:px-7 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        {/* The verdict, in one sentence and one bar. */}
        <section aria-label="Verification" className="flex flex-col justify-between gap-5 rounded-panel bg-none-tint p-6">
          <div>
            <p className="text-[13px] font-semibold text-muted">CV verification</p>
            <p className={`mt-1.5 text-[26px] font-bold leading-tight tracking-[-0.02em] ${tono}`}>{titular}</p>
            <p className="mt-1.5 text-[15px] text-muted">
              <span className="font-semibold text-ink">
                {n.verified} of {total}
              </span>{" "}
              claims verified{revision ? ` · embellishment risk ${revision.riesgo}` : ""}
            </p>
          </div>
          <StackedBar className="h-2.5 rounded-full" />
        </section>

        {/* The application's progress. */}
        <section aria-label="Application status" className="rounded-panel bg-none-tint p-6">
          <p className="text-[13px] font-semibold text-muted">Application status</p>
          <ol className="mt-4 grid grid-cols-3">
            {pasos.map((p, k) => {
              const opcional = "opcional" in p;
              const estado = p.hecho ? "hecho" : k === actual ? "actual" : "futuro";
              return (
                <li key={p.texto} aria-current={estado === "actual" ? "step" : undefined} className="relative flex flex-col gap-2 pr-3">
                  {k > 0 && (
                    <span
                      aria-hidden
                      className={`absolute right-[calc(100%-0px)] top-[13px] w-[calc(100%-28px)] ${
                        opcional ? "border-t-2 border-dashed border-rule" : `h-0.5 ${p.hecho ? "bg-ok" : "bg-rule"}`
                      }`}
                    />
                  )}
                  <span
                    aria-hidden
                    className={`relative flex h-7 w-7 items-center justify-center rounded-full text-[13px] font-bold ${
                      estado === "hecho"
                        ? "bg-ok text-white"
                        : estado === "actual"
                          ? "bg-surface text-accent ring-2 ring-accent"
                          : opcional
                            ? "border-2 border-dashed border-rule bg-surface text-muted"
                            : "bg-surface text-muted ring-1 ring-rule"
                    }`}
                  >
                    {estado === "hecho" ? (
                      <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M4 8.4l2.6 2.6L12 5.3" />
                      </svg>
                    ) : (
                      k + 1
                    )}
                  </span>
                  <span className={`text-sm font-semibold ${estado === "futuro" ? "text-muted" : "text-ink"}`}>{p.texto}</span>
                  <span className="text-[13px] text-muted">{p.nota}</span>
                </li>
              );
            })}
          </ol>
        </section>
      </div>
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

function Overview({ guide, onOpen }: { guide: Guide; onOpen: (id: string) => void }) {
  const perfil = usePerfil();
  const { checks, checkOrder, checkItem, itemLabel } = perfil;
  const c = counts(perfil);
  return (
    <>
      <div className="flex items-baseline gap-2 border-b-2 border-ink pb-3">
        <span className={`${num} text-[40px] font-medium leading-none`}>{c.verified}</span>
        <span className="text-sm text-muted">
          of <span className={num}>{checkOrder.length}</span> claims verified
        </span>
      </div>
      <StackedBar className="mt-3" />
      <dl className="mt-3 grid grid-cols-4 gap-2">
        {ORDEN_LEYENDA.map((s) => (
          <div key={s} className="flex flex-col-reverse">
            <dt className="flex items-center gap-1.5 text-[12px] text-muted">
              <Marca tono={TONO[s]} className="h-2 w-2" />
              {STATUS[s].short}
            </dt>
            <dd className={`${num} text-lg font-medium ${STATUS[s].text}`}>{c[s]}</dd>
          </div>
        ))}
      </dl>
      {perfil.revision && (
        <div className={`mt-5 rounded-control px-3.5 py-3 text-sm ${RIESGO[perfil.revision.riesgo].caja}`}>
          <Estado tono={RIESGO[perfil.revision.riesgo].tono}>Embellishment risk: {RIESGO[perfil.revision.riesgo].label}</Estado>
          <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-[13px]">
            {perfil.revision.motivos.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
          <p className={`mt-1.5 ${tMeta}`}>
            Up to <span className={num}>{perfil.revision.tope}</span> critical claims are checked in depth.
          </p>
        </div>
      )}
      {perfil.requisitos && perfil.requisitos.length > 0 && (
        <>
          <h3 className={`mt-6 mb-1 ${tFila}`}>What the position needs</h3>
          <ul className="divide-y divide-rule border-y border-rule">
            {perfil.requisitos.map((r) => (
              <li key={r.texto} className="flex items-start gap-2 py-2.5 text-sm">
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
        </>
      )}
      <h3 className={`mt-6 mb-1 ${tFila}`}>Needs your attention</h3>
      <ul className="divide-y divide-rule border-y border-rule">
        {issueIds(perfil).map((id) => {
          const ch = checks[id];
          const rojo = ch.critical && ch.status === "unverified";
          return (
            <li key={id} className="py-3 text-sm">
              <button onClick={() => onOpen(id)} className="block w-full rounded-[2px] text-left">
                <span className="flex flex-wrap items-center gap-x-2">
                  <Marca tono={rojo ? "riesgo" : TONO[ch.status]} />
                  <span className="flex-1 font-semibold">{ch.label}</span>
                  {ch.critical && <CriticalTag />}
                  <span className="text-[12px] text-muted">{itemLabel[checkItem[id]]}</span>
                </span>
                <span className="mt-0.5 block pl-[17px] text-[13px] text-muted">{ch.found ?? "No evidence either way."}</span>
              </button>
              <AskRow id={id} guide={guide} />
            </li>
          );
        })}
      </ul>
    </>
  );
}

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

function CriticalTag() {
  return <span className="text-[12px] font-semibold text-risk">Critical</span>;
}

function StackedBar({ className = "" }: { className?: string }) {
  const perfil = usePerfil();
  const { checkOrder } = perfil;
  const c = counts(perfil);
  return (
    <div className={`flex h-2 gap-px overflow-hidden rounded-[2px] bg-rule ${className}`}>
      {ORDEN_LEYENDA.map((s) => (
        <div key={s} className={STATUS[s].bar} style={{ width: `${(c[s] / checkOrder.length) * 100}%` }} />
      ))}
    </div>
  );
}

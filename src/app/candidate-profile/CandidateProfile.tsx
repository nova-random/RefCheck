"use client";

// Candidate profile as the hiring company sees it once the CV has been verified. Takes a Perfil: the
// demo one at /candidate-profile, or a real candidate's from src/lib/profile.ts.
//   · The CV itself, with every checked phrase highlighted by status; click one to see how we checked it.
//   · A compact timeline of the career as claimed vs as verified, sticky under the header, with outside
//     events (e.g. "Model S production starts") pinned in time.
//   · Suggested interview questions next to each finding, collected into an interview guide drawer.

import Link from "next/link";
import { createContext, useContext, useEffect, useState } from "react";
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
const RIESGO: Record<NonNullable<Perfil["revision"]>["riesgo"], { label: string; cls: string }> = {
  low: { label: "Low", cls: "bg-emerald-50 text-emerald-800 ring-emerald-200" },
  medium: { label: "Medium", cls: "bg-amber-50 text-amber-800 ring-amber-200" },
  high: { label: "High", cls: "bg-red-50 text-red-800 ring-red-200" },
};
const edge: Record<Status, string> = { false: "border-l-red-500", partial: "border-l-amber-400", unverified: "border-l-zinc-300", verified: "border-l-emerald-500" };
const focusRing = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500";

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

export function CandidateProfile({ perfil = demo, migas }: { perfil?: Perfil; migas?: Miga[] }) {
  return (
    <PerfilCtx.Provider value={perfil}>
      <Profile migas={migas} />
    </PerfilCtx.Provider>
  );
}

function Profile({ migas }: { migas?: Miga[] }) {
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
    <div className="min-h-screen bg-zinc-50 pb-24 text-zinc-900" style={{ "--tl": `${54 + 32 * stages.length}px` } as React.CSSProperties}>
      <AppHeader migas={migas} />

      <div className="sticky top-0 z-20 overflow-x-auto border-b border-zinc-200 bg-white/95 px-6 py-2 backdrop-blur">
        <div className="mx-auto max-w-7xl min-w-[760px]">
          <Timeline
            active={active}
            onStage={(id) => {
              setActive(id);
              scrollToItem(id);
            }}
            onEvent={open}
          />
        </div>
      </div>

      <main className="mx-auto grid max-w-7xl gap-6 px-6 py-6 lg:grid-cols-[1fr_400px]">
        <div className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <ModeToggle mode={mode} setMode={setMode} />
            <Legend />
          </div>
          <article className="rounded-sm bg-white px-6 py-8 font-serif leading-relaxed shadow-md ring-1 ring-zinc-200 sm:px-14 sm:py-12">
            <h2 className="font-sans text-3xl font-semibold tracking-tight">{candidate.name}</h2>
            <p className="mt-1 font-sans text-sm text-zinc-500">{[candidate.location, candidate.email].filter(Boolean).join(" · ")}</p>
            <p id="cv-summary" className="mt-5 scroll-mt-[calc(var(--tl)+40px)] text-[15px]">
              {text(candidate.headline)}
            </p>
            {sections.map((sec) => (
              <section key={sec.title} className="mt-8">
                <h3 className="mb-3 border-b border-zinc-300 pb-1 font-sans text-xs font-semibold tracking-widest text-zinc-500 uppercase">{sec.title}</h3>
                {sec.items.map((it) => (
                  <div key={it.id} id={`cv-${it.id}`} className={`-mx-4 mb-3 scroll-mt-[calc(var(--tl)+40px)] rounded-lg px-4 py-2 transition-colors ${active === it.id ? "bg-indigo-50/60 ring-1 ring-indigo-200" : ""}`}>
                    <div className="flex items-baseline justify-between gap-4">
                      <div className="text-[15px] font-semibold">
                        {text(it.heading)}
                        {it.sub.length > 0 && (
                          <span className="font-normal text-zinc-600">
                            {" — "}
                            {text(it.sub)}
                          </span>
                        )}
                      </div>
                      <div className="shrink-0 font-sans text-xs text-zinc-500">{text(it.dates)}</div>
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

        <aside className="h-fit rounded-xl bg-white shadow-sm ring-1 ring-zinc-200 lg:sticky lg:top-[var(--tl)] lg:max-h-[calc(100vh-var(--tl)-20px)] lg:overflow-y-auto">
          <div className="sticky top-0 z-10 flex border-b border-zinc-200 bg-white text-sm" role="tablist">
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
                className={`flex-1 border-b-2 px-3 py-2.5 ${focusRing} ${tab === k ? "border-indigo-600 font-medium text-indigo-700" : "border-transparent text-zinc-500 hover:text-zinc-800"}`}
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
                <button onClick={() => setTab("overview")} className={`mb-3 rounded text-xs text-zinc-500 hover:text-zinc-900 ${focusRing}`}>
                  ← Back to overview
                </button>
                <HowWeChecked check={checks[sel]} />
                <AskRow id={sel} guide={guide} />
              </div>
            ) : (
              <p className="text-sm text-zinc-500">Click a highlighted phrase in the CV, a stage, or a marker on the timeline to see how we checked it.</p>
            )}
          </div>
        </aside>
      </main>

      <GuideDrawer guide={guide} open={drawer} setOpen={setDrawer} onOpen={open} />
      <Informe perfil={perfil} guia={guide.picked} />
    </div>
  );
}

/* ───────────────────────── header ───────────────────────── */

function AppHeader({ migas }: { migas?: Miga[] }) {
  const { job, candidate } = usePerfil();
  return (
    <header className="border-b border-zinc-200 bg-white">
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 border-b border-zinc-100 px-6 py-2 text-xs text-zinc-500">
        {migas ? (
          migas.map((m, i) => (
            <span key={i} className="flex items-center gap-2">
              {i > 0 && <span aria-hidden>›</span>}
              {m.href ? (
                <Link href={m.href} className={`rounded hover:text-zinc-900 hover:underline ${focusRing}`}>
                  {m.texto}
                </Link>
              ) : (
                <span className="text-zinc-800">{m.texto}</span>
              )}
            </span>
          ))
        ) : (
          <>
            <span className="flex h-6 w-6 items-center justify-center rounded bg-indigo-600 text-[10px] font-bold text-white">A</span>
            <span className="font-semibold text-zinc-800">{job.company}</span>
            <span>·</span>
            <span>Hiring</span>
            <span>›</span>
            <span>{job.role}</span>
            <span>›</span>
            <span className="text-zinc-800">{candidate.name}</span>
          </>
        )}
      </nav>
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-4 px-6 py-4">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-indigo-100 font-semibold text-indigo-700">{candidate.initials}</div>
        <div className="flex-1">
          <h1 className="text-xl font-semibold">{candidate.name}</h1>
          <p className="text-sm text-zinc-500">
            Applied for <b className="font-medium text-zinc-700">{job.role}</b> on {job.appliedOn}
            {candidate.location && ` · ${candidate.location}`}
          </p>
        </div>
        <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700 ring-1 ring-indigo-200">Stage: {job.stage}</span>
        <span className="rounded-full bg-zinc-100 px-3 py-1 text-xs text-zinc-600">CV checked {candidate.checkedOn}</span>
        <button
          type="button"
          onClick={() => window.print()}
          title="Print the verification report, or save it as PDF"
          className={`rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 ${focusRing} focus-visible:ring-offset-2`}
        >
          Export PDF
        </button>
      </div>
    </header>
  );
}

/* ───────────────────────── timeline ───────────────────────── */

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
              className={`absolute -top-6 bottom-0 z-10 -translate-x-1/2 ${focusRing}`}
              style={{ left: `${pct(e.at)}%` }}
            >
              <span className={`absolute top-0 left-1/2 -translate-x-1/2 rounded px-1.5 py-0.5 text-[10px] whitespace-nowrap ${bad ? "bg-red-100 text-red-800 ring-1 ring-red-200 hover:bg-red-200" : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200"}`}>
                {e.label}
              </span>
              <span className={`absolute top-5 bottom-0 left-1/2 w-px ${bad ? "bg-red-400" : "bg-zinc-300"}`} />
            </button>
          );
        })}
        {[...stages].reverse().map((s) => {
          const on = active === s.id;
          return (
            <button key={s.id} onClick={() => onStage(s.id)} className={`relative block h-8 w-full rounded-md text-left ${focusRing} ${on ? "bg-indigo-50" : "hover:bg-zinc-50"}`}>
              <span className="absolute top-1/2 -left-36 w-32 -translate-y-1/2 truncate text-xs" title={s.label}>
                <span className={`font-medium ${on ? "text-indigo-700" : ""}`}>{s.label}</span>
              </span>
              <span className="absolute top-1.5 h-5 rounded border-2 border-dashed border-zinc-400" style={{ left: `${pct(s.claimed[0])}%`, width: `${pct(s.claimed[1]) - pct(s.claimed[0])}%` }} />
              {s.found && s.found[0] > s.claimed[0] && (
                <span className="absolute top-2 h-4 rounded-l bg-amber-400" style={{ left: `${pct(s.claimed[0])}%`, width: `${pct(s.found[0]) - pct(s.claimed[0])}%` }} />
              )}
              {s.found && <span className="absolute top-2 h-4 rounded bg-emerald-500" style={{ left: `${pct(s.found[0])}%`, width: `${pct(s.found[1]) - pct(s.found[0])}%` }} />}
              <span className="absolute top-2 flex h-4 items-center gap-0.5 pl-1.5" style={{ left: `${pct(s.found ? s.found[0] : s.claimed[0])}%` }}>
                {checkOrder
                  .filter((id) => checkItem[id] === s.id)
                  .map((id) => (
                    <span key={id} className={`h-2 w-2 rounded-full ring-2 ring-white ${STATUS[checks[id].status].bar}`} title={`${checks[id].label}: ${STATUS[checks[id].status].label}`} />
                  ))}
              </span>
            </button>
          );
        })}
        <div className="relative mt-1 h-4 border-t border-zinc-200 text-[10px] text-zinc-400">
          {Array.from({ length: Math.ceil(T1 - T0) }, (_, i) => T0 + i)
            .filter((y) => y % step === 1)
            .map((y) => (
              <span key={y} className="absolute -translate-x-1/2 pt-0.5" style={{ left: `${pct(y)}%` }}>
                {y}
              </span>
            ))}
        </div>
      </div>
      <div className="mt-6 w-28 shrink-0 space-y-1 text-[10px] text-zinc-500">
        <div className="flex items-center gap-1.5">
          <span className="h-2.5 w-5 rounded-sm border-2 border-dashed border-zinc-400" /> As claimed
        </div>
        <div className="flex items-center gap-1.5">
          <span className="h-2.5 w-5 rounded-sm bg-emerald-500" /> Verified
        </div>
        <div className="flex items-center gap-1.5">
          <span className="h-2.5 w-5 rounded-sm bg-amber-400" /> Not verified
        </div>
      </div>
    </div>
  );
}

/* ───────────────────────── CV ───────────────────────── */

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
            aria-label={`${s.t} — ${st.label}. Show how we checked.`}
            className={`rounded-sm px-0.5 text-left underline decoration-2 underline-offset-4 transition ${st.mark} ${focusRing} ${sel === id ? "ring-2 ring-indigo-500" : "hover:ring-1 hover:ring-zinc-300"}`}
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
    <div className="flex rounded-lg bg-white p-0.5 text-xs ring-1 ring-zinc-200">
      {(["all", "issues", "off"] as const).map((m) => (
        <button key={m} onClick={() => setMode(m)} aria-pressed={mode === m} className={`rounded-md px-2.5 py-1 ${focusRing} ${mode === m ? "bg-zinc-900 text-white" : "text-zinc-600 hover:text-zinc-900"}`}>
          {m === "all" ? "All checks" : m === "issues" ? "Only issues" : "Original CV"}
        </button>
      ))}
    </div>
  );
}

function Legend() {
  return (
    <div className="flex flex-wrap gap-3 text-xs text-zinc-600">
      {(["verified", "partial", "unverified", "false"] as Status[]).map((s) => (
        <span key={s} className="flex items-center gap-1">
          <span className={`px-1 underline decoration-2 underline-offset-2 ${STATUS[s].mark}`}>abc</span> {STATUS[s].label}
        </span>
      ))}
    </div>
  );
}

/* ───────────────────────── side panel ───────────────────────── */

function Overview({ guide, onOpen }: { guide: Guide; onOpen: (id: string) => void }) {
  const perfil = usePerfil();
  const { checks, checkOrder, checkItem, itemLabel } = perfil;
  const c = counts(perfil);
  return (
    <>
      <div className="text-3xl font-semibold">
        {c.verified}
        <span className="text-base font-normal text-zinc-400"> / {checkOrder.length} claims verified</span>
      </div>
      <StackedBar className="mt-3" />
      <div className="mt-2 grid grid-cols-4 gap-1 text-center text-xs">
        {(["verified", "partial", "unverified", "false"] as Status[]).map((s) => (
          <div key={s} className={STATUS[s].text}>
            <div className="text-lg font-semibold">{c[s]}</div>
            {STATUS[s].short}
          </div>
        ))}
      </div>
      {perfil.revision && (
        <div className={`mt-5 rounded-lg p-3 text-sm ring-1 ${RIESGO[perfil.revision.riesgo].cls}`}>
          <div className="font-semibold">Embellishment risk: {RIESGO[perfil.revision.riesgo].label}</div>
          <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs">
            {perfil.revision.motivos.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
          <div className="mt-1.5 text-xs opacity-80">Up to {perfil.revision.tope} critical claims are checked in depth.</div>
        </div>
      )}
      {perfil.requisitos && perfil.requisitos.length > 0 && (
        <>
          <div className="mt-5 mb-2 text-xs font-semibold tracking-wide text-zinc-500 uppercase">What the position needs</div>
          <ul className="space-y-1.5">
            {perfil.requisitos.map((r) => (
              <li key={r.texto} className="flex items-start gap-2 text-sm">
                <StatusDot status={r.status} size={14} />
                <span className="flex-1">
                  <span className="font-medium">{r.texto}</span>
                  {!r.critico && <span className="text-zinc-400"> · nice-to-have</span>}
                  <span className="block text-xs text-zinc-600">
                    {r.estado}: {r.motivo}
                  </span>
                  {r.quien && <span className="block text-xs text-indigo-700">{r.quien}</span>}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="mt-5 mb-2 text-xs font-semibold tracking-wide text-zinc-500 uppercase">Needs your attention</div>
      <ul className="space-y-2">
        {issueIds(perfil).map((id) => {
          const ch = checks[id];
          const rojo = ch.critical && ch.status === "unverified";
          return (
            <li key={id} className={`rounded-lg border-l-4 bg-white p-3 text-sm ring-1 ${rojo ? "border-l-red-500 ring-red-300" : `ring-zinc-200 ${edge[ch.status]}`}`}>
              <button onClick={() => onOpen(id)} className={`block w-full rounded text-left ${focusRing}`}>
                <div className="flex items-center gap-2">
                  <StatusDot status={ch.status} size={14} />
                  <span className="flex-1 font-medium">{ch.label}</span>
                  {ch.critical && <CriticalTag />}
                  <span className="text-[11px] text-zinc-400">{itemLabel[checkItem[id]]}</span>
                </div>
                <div className="mt-0.5 text-xs text-zinc-600">{ch.found ?? "No evidence either way."}</div>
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
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-base font-semibold">{check.label}</h3>
        <Pill status={check.status} />
      </div>
      {check.critical && (
        <div className={`rounded-lg p-2.5 text-xs ring-1 ${check.status === "unverified" ? "bg-red-50 text-red-800 ring-red-200" : "bg-indigo-50 text-indigo-800 ring-indigo-200"}`}>
          <span className="font-semibold">Critical for this role.</span> {check.critical}
          {check.status === "unverified" && " No source could confirm it: ask about it first in the interview."}
        </div>
      )}
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-lg bg-zinc-100 p-3">
          <div className="mb-1 text-[11px] font-semibold tracking-wide text-zinc-500 uppercase">CV says</div>
          <div>“{check.claimed}”</div>
        </div>
        <div className={`rounded-lg p-3 ${STATUS[check.status].bg}`}>
          <div className="mb-1 text-[11px] font-semibold tracking-wide text-zinc-500 uppercase">We found</div>
          <div className={STATUS[check.status].text}>{check.found ?? "No evidence either way."}</div>
        </div>
      </div>
      <div>
        <div className="mb-1 flex items-center justify-between text-[11px] font-semibold tracking-wide text-zinc-500 uppercase">
          <span>How we checked</span>
          {check.confidence > 0 && <span className="normal-case">confidence {check.confidence}%</span>}
        </div>
        <ol className="space-y-1.5">
          {check.method.map((m, i) => (
            <li key={i} className="flex gap-2">
              <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-zinc-200 text-[10px] font-semibold text-zinc-600">{i + 1}</span>
              <span className="text-zinc-700">{m}</span>
            </li>
          ))}
        </ol>
      </div>
      {check.sources.length > 0 && (
        <div>
          <div className="mb-1 text-[11px] font-semibold tracking-wide text-zinc-500 uppercase">Sources</div>
          <ul className="space-y-1.5">
            {check.sources.map((s, i) => (
              <li key={i} className="rounded-md border border-zinc-200 bg-white px-2.5 py-1.5">
                <div className="flex items-center gap-2">
                  <span className="rounded bg-zinc-100 px-1.5 text-[10px] font-medium text-zinc-600">{s.kind}</span>
                  <span className="font-medium">{s.name}</span>
                </div>
                <div className="text-xs text-zinc-500">{s.detail}</div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/* ───────────────────────── interview guide ───────────────────────── */

function AskRow({ id, guide }: { id: string; guide: Guide }) {
  const { checks } = usePerfil();
  const q = checks[id].question;
  if (!q) return null;
  const on = guide.has(id);
  return (
    <div className="mt-2 flex items-start gap-2 border-t border-dashed border-zinc-200 pt-2 text-xs">
      <span className="flex-1 text-zinc-700">
        <span className="font-semibold text-indigo-600">Ask: </span>
        {q}
      </span>
      <button
        onClick={() => guide.toggle(id)}
        aria-pressed={on}
        aria-label={on ? "Remove from interview guide" : "Add to interview guide"}
        title={on ? "In your interview guide — click to remove" : "Add to interview guide"}
        className={`shrink-0 rounded px-1.5 py-0.5 font-medium ${focusRing} ${on ? "bg-indigo-600 text-white" : "text-indigo-600 ring-1 ring-indigo-200 hover:bg-indigo-50"}`}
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
    const body = [`Interview guide — ${candidate.name}, ${job.role}`, "", ...inGuide.map((id, i) => `${i + 1}. ${checks[id].question}`)].join("\n");
    await navigator.clipboard.writeText(body);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className={`fixed right-5 bottom-5 z-30 flex items-center gap-2 rounded-full bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white shadow-lg hover:bg-indigo-700 ${focusRing} focus-visible:ring-offset-2`}
      >
        Interview guide <span className="rounded-full bg-white/25 px-2 text-xs">{inGuide.length}</span>
      </button>

      <div className={`fixed inset-0 z-40 bg-zinc-900/20 transition-opacity ${open ? "opacity-100" : "pointer-events-none opacity-0"}`} onClick={() => setOpen(false)} />
      <section
        role="dialog"
        aria-label="Interview guide"
        inert={!open}
        className={`fixed top-0 right-0 z-50 flex h-full w-full max-w-md flex-col bg-white shadow-2xl transition-transform duration-200 ${open ? "translate-x-0" : "translate-x-full"}`}
      >
        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4">
          <div>
            <h2 className="font-semibold">Interview guide</h2>
            <p className="text-xs text-zinc-500">
              {candidate.name} · {job.role}
            </p>
          </div>
          <button onClick={() => setOpen(false)} className={`rounded px-2 py-1 text-zinc-400 hover:text-zinc-800 ${focusRing}`} aria-label="Close">
            ✕
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4 text-sm">
          <div>
            <div className="mb-1.5 text-[11px] font-semibold tracking-wide text-zinc-500 uppercase">In your guide · {inGuide.length}</div>
            {inGuide.length === 0 && <p className="text-zinc-400">Nothing yet. Add questions from the suggestions below, or from any finding.</p>}
            <ol className="space-y-1.5">
              {inGuide.map((id, i) => (
                <li key={id} className="flex gap-2 rounded-lg bg-indigo-50 p-2.5 text-indigo-950">
                  <span className="font-semibold text-indigo-400">{i + 1}.</span>
                  <button onClick={() => onOpen(id)} className={`flex-1 rounded text-left hover:underline ${focusRing}`}>
                    {checks[id].question}
                    <span className="mt-0.5 flex items-center gap-1 text-[11px] text-indigo-500">
                      <StatusDot status={checks[id].status} size={11} /> {checks[id].label} · {itemLabel[checkItem[id]]}
                    </span>
                  </button>
                  <button onClick={() => guide.toggle(id)} className={`self-start rounded px-1 text-indigo-300 hover:text-indigo-700 ${focusRing}`} aria-label="Remove from guide">
                    ✕
                  </button>
                </li>
              ))}
            </ol>
          </div>
          {rest.length > 0 && (
            <div>
              <div className="mb-1.5 text-[11px] font-semibold tracking-wide text-zinc-500 uppercase">Suggested · {rest.length}</div>
              <ul className="space-y-1">
                {rest.map((id) => (
                  <li key={id} className="flex items-start gap-2 rounded-lg p-1.5 hover:bg-zinc-50">
                    <StatusDot status={checks[id].status} size={14} />
                    <button onClick={() => onOpen(id)} className={`flex-1 rounded text-left text-zinc-600 hover:text-zinc-900 ${focusRing}`}>
                      {checks[id].question}
                    </button>
                    <button onClick={() => guide.toggle(id)} className={`shrink-0 rounded px-1.5 text-xs text-indigo-600 ring-1 ring-indigo-200 hover:bg-indigo-50 ${focusRing}`}>
                      + Add
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="border-t border-zinc-200 p-4">
          <button
            onClick={copy}
            disabled={inGuide.length === 0}
            className={`w-full rounded-lg bg-zinc-900 py-2.5 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-40 ${focusRing}`}
          >
            {copied ? "✓ Copied to clipboard" : `Copy ${inGuide.length} question${inGuide.length === 1 ? "" : "s"}`}
          </button>
        </div>
      </section>
    </>
  );
}

/* ───────────────────────── small bits ───────────────────────── */

function Pill({ status }: { status: Status }) {
  const s = STATUS[status];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ${s.bg} ${s.text} ${s.ring}`}>
      <span className="font-bold">{s.icon}</span> {s.label}
    </span>
  );
}

function CriticalTag() {
  return <span className="rounded bg-red-600 px-1.5 text-[10px] font-semibold tracking-wide text-white uppercase">Critical</span>;
}

function StatusDot({ status, size = 18 }: { status: Status; size?: number }) {
  const s = STATUS[status];
  return (
    <span className={`inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white ${s.bar}`} style={{ width: size, height: size, fontSize: size * 0.6 }} aria-label={s.label}>
      {s.icon}
    </span>
  );
}

function StackedBar({ className = "" }: { className?: string }) {
  const perfil = usePerfil();
  const { checkOrder } = perfil;
  const c = counts(perfil);
  return (
    <div className={`flex h-2 overflow-hidden rounded-full bg-zinc-100 ${className}`}>
      {(["verified", "partial", "unverified", "false"] as Status[]).map((s) => (
        <div key={s} className={STATUS[s].bar} style={{ width: `${(c[s] / checkOrder.length) * 100}%` }} />
      ))}
    </div>
  );
}

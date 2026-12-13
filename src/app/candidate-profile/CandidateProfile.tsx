"use client";

// Candidate Dossier: a 2-column Decision Cockpit.
// Left workspace: tabs for Findings & Timeline (default), Annotated CV, and Referees.
// Right sticky inspector: selected claim evidence ("CV says" vs "We found", sources, guide toggle)
// plus the live Verification Agent banner and Interview Guide builder.
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { DecisionControl } from "@/components/DecisionControl";
import { btn1, btn2, Cajon, Etiqueta, etiquetaSeccion, Marca, Miga as MigaRuta, num, tarjeta, tMeta, type Tono } from "@/components/ui";
import { useDecisions } from "@/lib/decisions";
import { type Check, counts, demo, type Perfil, type Seg, STATUS, type Status, statusOrder } from "./data";
import { Informe } from "./Informe";

const PerfilCtx = createContext<Perfil>(demo);
const usePerfil = () => useContext(PerfilCtx);

function byRisk(checks: Perfil["checks"]) {
  return (a: string, b: string) => statusOrder.indexOf(checks[a].status) - statusOrder.indexOf(checks[b].status);
}
const withQuestion = ({ checks, checkOrder }: Perfil) => checkOrder.filter((id) => checks[id].question).sort(byRisk(checks));

const RIESGO: Record<NonNullable<Perfil["revision"]>["riesgo"], { label: string; tono: Tono; caja: string }> = {
  low: { label: "Low", tono: "ok", caja: "bg-ok-tint text-ok" },
  medium: { label: "Medium", tono: "revisar", caja: "bg-review-tint text-review" },
  high: { label: "High", tono: "riesgo", caja: "bg-risk-tint text-risk" },
};
const TONO: Record<Status, Tono> = { verified: "ok", partial: "revisar", unverified: "ninguno", false: "riesgo" };
const ORDEN_LEYENDA: Status[] = ["verified", "partial", "unverified", "false"];

type Mode = "all" | "issues" | "off";

function useGuide(initial: string[]) {
  const [picked, setPicked] = useState<string[]>(initial);
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  // Questions the recruiter writes themselves, on top of the suggested ones.
  const [propias, setPropias] = useState<string[]>([]);
  const add = (texto: string) => setPropias((p) => (texto.trim() && !p.includes(texto.trim()) ? [...p, texto.trim()] : p));
  const quitar = (texto: string) => setPropias((p) => p.filter((x) => x !== texto));
  return { picked, toggle, has: (id: string) => picked.includes(id), propias, add, quitar };
}
type Guide = ReturnType<typeof useGuide>;

/** Breadcrumb back into the app, e.g. Jobs › Backend › Rafael C. */
export interface Miga {
  href?: string;
  texto: string;
}

/** How far the reference check got, for the application's progress in the header. */
export type Referencias = "none" | "asked" | "replied";

/**
 * `flujo` draws how the CV was checked, step by step, unfolded under the name (it gets the function that
 * opens a claim). `enCurso` is the one-line live status that replaces the summary while anything is still
 * running, referees included; pressing it unfolds the flow (it gets that toggle and whether it's open). Once
 * it's all done, the summary ends with a link that unfolds the same flow. `abrirEnFlujo`: start unfolded, for a
 * CV just uploaded, so the check is watched as it happens.
 */
export function CandidateProfile({
  perfil = demo,
  migas,
  referencias = "none",
  posId,
  candId,
  agentBanner,
  refereesSection,
  refereesLabel,
  flujo,
  enCurso,
  abrirEnFlujo = false,
}: {
  perfil?: Perfil;
  migas?: Miga[];
  referencias?: Referencias;
  posId?: string;
  candId?: string;
  agentBanner?: ReactNode;
  refereesSection?: ReactNode;
  refereesLabel?: string;
  flujo?: (onSelect: (id: string) => void) => ReactNode;
  enCurso?: (alternarFlujo: () => void, abierto: boolean) => ReactNode;
  abrirEnFlujo?: boolean;
}) {
  return (
    <PerfilCtx.Provider value={perfil}>
      <Profile
        flujo={flujo}
        enCurso={enCurso}
        abrirEnFlujo={abrirEnFlujo && !!flujo}
        migas={migas}
        referencias={referencias}
        posId={posId}
        candId={candId}
        agentBanner={agentBanner}
        refereesSection={refereesSection}
        refereesLabel={refereesLabel}
      />
    </PerfilCtx.Provider>
  );
}

function Profile({
  migas,
  referencias,
  posId,
  candId,
  agentBanner,
  refereesSection,
  refereesLabel,
  flujo,
  enCurso,
  abrirEnFlujo,
}: {
  migas?: Miga[];
  referencias: Referencias;
  posId?: string;
  candId?: string;
  agentBanner?: ReactNode;
  refereesSection?: ReactNode;
  refereesLabel?: string;
  flujo?: (onSelect: (id: string) => void) => ReactNode;
  enCurso?: (alternarFlujo: () => void, abierto: boolean) => ReactNode;
  abrirEnFlujo: boolean;
}) {
  const perfil = usePerfil();
  const { candidate, sections, checkItem, checkOrder, checks, stages, guide: initialGuide, itemLabel } = perfil;
  const orderedChecks = useMemo(() => [...checkOrder].sort(byRisk(checks)), [checkOrder, checks]);
  const [findingsFilter, setFindingsFilter] = useState<"issues" | "all">("issues");
  const [sel, setSel] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("all");
  const [flujoAbierto, setFlujoAbierto] = useState(abrirEnFlujo);
  const alternarFlujo = () => setFlujoAbierto((x) => !x);
  const [active, setActive] = useState<string | null>(null);
  const [abiertas, setAbiertas] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);
  const [guiaAbierta, setGuiaAbierta] = useState(false);
  const guiaRef = useRef<HTMLDivElement>(null);
  // The open guide closes with Escape or a press anywhere outside it, except over an open claim, which can add to it.
  useEffect(() => {
    if (!guiaAbierta) return;
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && !sel && setGuiaAbierta(false);
    const fuera = (e: PointerEvent) => {
      if (!sel && !guiaRef.current?.contains(e.target as Node)) setGuiaAbierta(false);
    };
    window.addEventListener("keydown", tecla);
    window.addEventListener("pointerdown", fuera);
    return () => {
      window.removeEventListener("keydown", tecla);
      window.removeEventListener("pointerdown", fuera);
    };
  }, [guiaAbierta, sel]);
  const guide = useGuide(initialGuide);
  const { getDecision, setDecision } = useDecisions();
  const decision = posId && candId ? getDecision(posId, candId) : null;

  const alternar = (id: string) => setAbiertas((x) => (x.includes(id) ? x.filter((y) => y !== id) : [...x, id]));
  /** Opens one claim over the page, wherever it was picked from (the CV, the list, the timeline, the guide). */
  const select = (id: string) => {
    setSel(id);
    setActive(checkItem[id]);
  };
  const text = (segs: Seg[]) => <AnnotatedText segs={segs} mode={mode} sel={sel} onSelect={select} />;

  const issues = useMemo(() => orderedChecks.filter((id) => checks[id].status !== "verified"), [orderedChecks, checks]);
  const visibleFindings = findingsFilter === "all" || issues.length === 0 ? orderedChecks : issues;

  const inGuide = withQuestion(perfil).filter(guide.has);
  const restQuestions = withQuestion(perfil).filter((id) => !guide.has(id));

  const nPreguntas = inGuide.length + guide.propias.length;
  const [nueva, setNueva] = useState("");
  // Printing only the questions: the report switches to that page, prints, and goes back.
  const [soloPreguntas, setSoloPreguntas] = useState(false);
  useEffect(() => {
    if (!soloPreguntas) return;
    const fin = () => setSoloPreguntas(false);
    window.addEventListener("afterprint", fin);
    const t = setTimeout(() => window.print(), 60);
    return () => {
      clearTimeout(t);
      window.removeEventListener("afterprint", fin);
    };
  }, [soloPreguntas]);

  async function copyGuide() {
    const body = [`Interview questions: ${candidate.name}, ${perfil.job.role}`, "", ...[...inGuide.map((id) => checks[id].question), ...guide.propias].map((q, i) => `${i + 1}. ${q}`)].join("\n");
    await navigator.clipboard.writeText(body);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const requisitos = perfil.requisitos ?? [];
  const peor = (xs: Status[]): Tono => TONO[statusOrder.find((st) => xs.includes(st)) ?? "verified"];
  const secciones = [
    requisitos.length > 0 && "match",
    "timeline",
    perfil.revision && "embellishment",
    refereesSection && "referees",
  ].filter(Boolean) as string[];
  const todasAbiertas = secciones.every((x) => abiertas.includes(x));

  return (
    <div className="pb-16">
      <AppHeader
        migas={migas}
        decision={decision}
        onDecision={posId && candId ? (next) => setDecision(posId, candId, next) : undefined}
        conReferentes={!!refereesSection}
        enCurso={enCurso?.(alternarFlujo, flujoAbierto)}
        onFlujo={flujo ? alternarFlujo : undefined}
        flujoAbierto={flujoAbierto}
        flujo={flujo && flujoAbierto ? flujo(select) : null}
        nPreguntas={nPreguntas}
        onGuia={() => setTimeout(() => setGuiaAbierta(true))}
      />

      <main className="mx-auto grid max-w-[1360px] grid-cols-1 gap-8 px-4 pt-8 sm:px-8 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
        {/* The CV itself, as a page, with every checked claim marked: pressing one opens how it was checked. */}
        <div className="flex min-w-0 flex-col gap-4">
          {agentBanner}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <ModeToggle mode={mode} setMode={setMode} />
            <Legend />
          </div>
          <div className={`${tarjeta} px-6 py-8 shadow-[0_1px_2px_rgb(0_0_0/0.04),0_16px_40px_-24px_rgb(0_0_0/0.18)] sm:px-12 sm:py-11`}>
            <article className="leading-relaxed">
              <h3 className="text-[22px] font-semibold leading-tight tracking-[-0.02em]">{candidate.name}</h3>
              <p className={`mt-1 mb-5 ${tMeta}`}>{[candidate.location, candidate.email].filter(Boolean).join(" · ")}</p>
              <p id="cv-summary" className="text-[15px]">
                {text(candidate.headline)}
              </p>
              {sections.map((sec) => (
                <section key={sec.title} className="mt-7">
                  <h4 className={`mb-3 border-b border-rule pb-1 ${etiquetaSeccion}`}>{sec.title}</h4>
                  {sec.items.map((it) => (
                    <div key={it.id} id={`cv-${it.id}`} className={`-mx-3 mb-3 rounded-control px-3 py-2 transition-colors duration-[120ms] ${active === it.id ? "bg-accent-tint/70" : ""}`}>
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

          <div className="mt-4 flex items-center justify-between gap-3">
            <h2 className="text-[22px] font-semibold tracking-[-0.015em] text-ink">Beyond the CV</h2>
            <button type="button" onClick={() => setAbiertas(todasAbiertas ? [] : secciones)} className="text-[14px] text-accent hover:underline">
              {todasAbiertas ? "Collapse all" : "Expand all"}
            </button>
          </div>

          {requisitos.length > 0 && (
            <Seccion
              id="match"
              titulo="Does the CV meet the job?"
              resumen={`${requisitos.filter((r) => r.status === "verified").length} of ${requisitos.length} requirements confirmed`}
              tono={peor(requisitos.map((r) => r.status))}
              abierta={abiertas.includes("match")}
              onToggle={alternar}
            >
              <ul className="divide-y divide-rule">
                {requisitos.map((r) => (
                  <li key={r.texto} className="flex items-start gap-3 py-3 text-sm first:pt-0 last:pb-0">
                    <Marca tono={TONO[r.status]} className="mt-1.5 h-2 w-2" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-ink">{r.texto}</span>
                        {!r.critico && <span className="text-[12px] text-muted">nice-to-have</span>}
                      </div>
                      <p className="text-[13px] text-muted">
                        {r.estado}: {r.motivo}
                      </p>
                      {r.quien && <p className="mt-0.5 text-[12.5px] font-medium text-ink">{r.quien}</p>}
                    </div>
                  </li>
                ))}
              </ul>
            </Seccion>
          )}

          <Seccion
            id="timeline"
            titulo="Career timeline"
            resumen={`${stages.length} ${stages.length === 1 ? "stage" : "stages"}, what the CV claims against what is on record`}
            tono="ninguno"
            abierta={abiertas.includes("timeline")}
            onToggle={alternar}
          >
            <div className="overflow-x-auto">
              <div className="min-w-[640px]">
                <Timeline active={active} onStage={setActive} onEvent={select} />
              </div>
            </div>
          </Seccion>

          {perfil.revision && (
            <Seccion
              id="embellishment"
              titulo="Is the CV embellished?"
              resumen={`${RIESGO[perfil.revision.riesgo].label} risk`}
              tono={RIESGO[perfil.revision.riesgo].tono}
              abierta={abiertas.includes("embellishment")}
              onToggle={alternar}
            >
              {perfil.revision.motivos.length > 0 && (
                <ul className="list-disc space-y-1 pl-5 text-[14px] text-ink">
                  {perfil.revision.motivos.map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
              )}
              <p className={`mt-2.5 ${tMeta}`}>
                Up to <span className={num}>{perfil.revision.tope}</span> critical claims prioritized for deep verification.
              </p>
            </Seccion>
          )}

          {refereesSection && (
            <Seccion
              id="referees"
              titulo="What referees say"
              resumen={refereesLabel ?? (referencias === "replied" ? "Replies in" : referencias === "asked" ? "Invited, waiting" : "Not asked yet")}
              tono={referencias === "replied" ? "ok" : referencias === "asked" ? "pendiente" : "ninguno"}
              abierta={abiertas.includes("referees")}
              onToggle={alternar}
              sinMarco
            >
              {refereesSection}
            </Seccion>
          )}
        </div>

        {/* Beside the CV: what needs a look, and the questions to take to the interview. */}
        <aside className="flex flex-col gap-5 lg:sticky lg:top-16 lg:max-h-[calc(100dvh-5rem)] lg:overflow-y-auto">
          <section aria-label="Claims" className={`${tarjeta} overflow-hidden`}>
            <div className="flex flex-wrap items-center justify-between gap-2 px-5 pb-3 pt-5">
              <h2 className="text-[19px] font-semibold tracking-[-0.015em] text-ink">{issues.length ? "What needs a look" : "Every claim checks out"}</h2>
              {issues.length > 0 && (
                <button type="button" onClick={() => setFindingsFilter(findingsFilter === "all" ? "issues" : "all")} className="text-[13px] text-accent hover:underline">
                  {findingsFilter === "all" ? `Only the ${issues.length} to look at` : `All ${orderedChecks.length} claims`}
                </button>
              )}
            </div>
            <ul className="divide-y divide-rule border-t border-rule">
              {visibleFindings.map((id) => {
                const ch = checks[id];
                return (
                  <li key={id}>
                    <button type="button" onClick={() => select(id)} className="flex w-full items-start gap-2.5 px-5 py-3 text-left hover:bg-paper/60">
                      <Marca tono={TONO[ch.status]} className="mt-[7px] h-2 w-2" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[14px] font-semibold text-ink">{ch.label}</span>
                        <span className={`block text-[13px] ${ch.found ? STATUS[ch.status].text : "text-muted"}`}>{ch.found ?? STATUS[ch.status].label}</span>
                      </span>
                      <span aria-hidden className="mt-0.5 text-muted">›</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>

        </aside>
      </main>

      {/* The interview questions: opened from the button in the header, over the page. */}
      <div ref={guiaRef} className="print:hidden">
        {guiaAbierta && (
          <div className="fixed inset-0 z-40 flex items-center justify-center bg-ink/35 p-4" onClick={(e) => e.target === e.currentTarget && setGuiaAbierta(false)}>
          <section
            id="guia-entrevista"
            role="dialog"
            aria-modal="true"
            aria-label="Interview questions"
            className={`${tarjeta} flex max-h-[min(86vh,760px)] w-full max-w-2xl flex-col gap-5 overflow-y-auto p-6 shadow-pop sm:p-8`}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-[26px] font-semibold tracking-[-0.02em] text-ink">Interview questions</h2>
                <p className="mt-1 text-[14px] text-muted">The questions to take into the interview with {candidate.name.split(" ")[0]}. Write your own, add the suggested ones, then print or copy the list.</p>
                <p className="mt-1 text-[13px] text-muted">
                  <span className={num}>{nPreguntas}</span> in your list · <span className={num}>{restQuestions.length}</span> more suggested
                </p>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setGuiaAbierta(false)}
                  aria-label="Close the interview guide"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-control text-muted transition-colors duration-[120ms] hover:bg-none-tint hover:text-ink"
                >
                  ✕
                </button>
              </div>
            </div>

              {/* Writing a question of one's own comes first: it is what the list is for. */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  guide.add(nueva);
                  setNueva("");
                }}
                className="flex items-center gap-2"
              >
                <input
                  value={nueva}
                  onChange={(e) => setNueva(e.target.value)}
                  placeholder="Write your own question"
                  aria-label="Write your own question"
                  className="min-h-12 min-w-0 flex-1 rounded-control border border-control-border bg-surface px-4 text-[15px] text-ink"
                />
                <button type="submit" disabled={!nueva.trim()} className={`${btn1} min-h-12! px-5!`}>
                  + Add question
                </button>
              </form>

              {nPreguntas === 0 ? (
                <p className="rounded-control bg-none-tint px-4 py-3 text-[14px] text-muted">Your list is empty. Write a question above, add one of the suggested ones below, or open any marked phrase of the CV and press “+ Add”.</p>
              ) : (
                <ol className="divide-y divide-rule rounded-control border border-rule text-[15px]">
                  {inGuide.map((id, i) => (
                    <li key={id} className="flex items-center gap-3 px-4 py-3">
                      <span className={`${num} text-muted`}>{i + 1}.</span>
                      <button type="button" onClick={() => select(id)} className="flex-1 text-left text-ink hover:underline">
                        {checks[id].question}
                      </button>
                      <button type="button" onClick={() => guide.toggle(id)} className="shrink-0 rounded-full border border-control-border px-3 py-1 text-[13px] font-medium text-ink hover:bg-none-tint">
                        Remove
                      </button>
                    </li>
                  ))}
                  {guide.propias.map((q, i) => (
                    <li key={q} className="flex items-center gap-3 px-4 py-3">
                      <span className={`${num} text-muted`}>{inGuide.length + i + 1}.</span>
                      <span className="flex-1 text-ink">
                        {q} <span className="text-muted">· yours</span>
                      </span>
                      <button type="button" onClick={() => guide.quitar(q)} className="shrink-0 rounded-full border border-control-border px-3 py-1 text-[13px] font-medium text-ink hover:bg-none-tint">
                        Remove
                      </button>
                    </li>
                  ))}
                </ol>
              )}

              {restQuestions.length > 0 && (
                <div>
                  <h3 className="mb-2 text-[15px] font-semibold text-ink">
                    Suggested from the CV check <span className="font-normal text-muted">{restQuestions.length}</span>
                  </h3>
                  <ul className="divide-y divide-rule rounded-control border border-rule text-[15px]">
                    {restQuestions.map((id) => (
                      <li key={id} className="flex items-center gap-3 px-4 py-3">
                        <Marca tono={TONO[checks[id].status]} className="h-2 w-2" />
                        <button type="button" onClick={() => select(id)} className="flex-1 text-left text-muted hover:text-ink">
                          {checks[id].question}
                        </button>
                        <button type="button" onClick={() => guide.toggle(id)} className="shrink-0 rounded-full bg-ink px-3.5 py-1.5 text-[13px] font-semibold text-paper hover:bg-accent-hover">
                          + Add
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="sticky -bottom-6 -mb-6 flex flex-wrap items-center justify-end gap-2 border-t border-rule bg-surface py-4 sm:-bottom-8 sm:-mb-8">
                <button type="button" onClick={copyGuide} disabled={nPreguntas === 0} className={btn2}>
                  {copied ? "Copied" : "Copy the list"}
                </button>
                <button type="button" onClick={() => setSoloPreguntas(true)} disabled={nPreguntas === 0} title="Print only the questions, or save them as PDF" className={btn1}>
                  Print the questions
                </button>
              </div>
          </section>
          </div>
        )}
      </div>

      {/* One claim, over the page: what the CV says, what we found, how it was checked and what to ask. */}
      {sel && checks[sel] && (
        <Cajon titulo={itemLabel[checkItem[sel]] ?? "Claim"} onCerrar={() => setSel(null)}>
          <div className="flex flex-col gap-4 px-6 py-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <h2 className="text-[22px] font-semibold leading-tight tracking-[-0.015em] text-ink">{checks[sel].label}</h2>
              <span className={`inline-flex items-center gap-1.5 text-[14px] font-medium ${STATUS[checks[sel].status].text}`}>
                <Marca tono={TONO[checks[sel].status]} />
                {STATUS[checks[sel].status].label}
              </span>
            </div>
            <HowWeChecked check={checks[sel]} />
            <AskRow id={sel} guide={guide} />
          </div>
        </Cajon>
      )}

      <Informe perfil={perfil} guia={guide.picked} propias={guide.propias} soloPreguntas={soloPreguntas} />
    </div>
  );
}

const Flecha = ({ abierta }: { abierta: boolean }) => (
  <svg aria-hidden width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={`mt-1 shrink-0 text-muted transition-transform duration-200 ${abierta ? "rotate-180" : ""}`}>
    <path d="m4 6 4 4 4-4" />
  </svg>
);

/**
 * One section of the report, closed until asked for. Closed, it still answers its question in one line
 * (`resumen`, with the dot of its worst finding), so the page can be read without opening anything.
 */
function Seccion({
  id,
  titulo,
  resumen,
  tono,
  abierta,
  onToggle,
  sinMarco,
  children,
}: {
  id: string;
  titulo: string;
  resumen: string;
  tono: Tono;
  abierta: boolean;
  onToggle: (id: string) => void;
  sinMarco?: boolean;
  children: ReactNode;
}) {
  return (
    <section id={`s-${id}`} className={`${tarjeta} scroll-mt-16 overflow-hidden`}>
      <h3>
        <button type="button" aria-expanded={abierta} aria-controls={`c-${id}`} onClick={() => onToggle(id)} className="flex w-full items-start gap-3 px-6 py-4 text-left hover:bg-paper/60">
          <Marca tono={tono} className="mt-[9px] h-2 w-2" />
          <span className="min-w-0 flex-1">
            <span className="block text-[17px] font-semibold tracking-[-0.01em] text-ink">{titulo}</span>
            <span className="block text-[14px] text-muted">{resumen}</span>
          </span>
          <Flecha abierta={abierta} />
        </button>
      </h3>
      {abierta && (
        <div id={`c-${id}`} className={sinMarco ? "border-t border-rule [&>section]:rounded-none [&>section]:border-0" : "border-t border-rule px-6 py-5"}>
          {children}
        </div>
      )}
    </section>
  );
}

/* header */

function AppHeader({
  migas,
  decision,
  onDecision,
  conReferentes,
  enCurso,
  onFlujo,
  flujoAbierto,
  flujo,
  nPreguntas,
  onGuia,
}: {
  /** The interview questions picked so far, and how to open them. */
  nPreguntas: number;
  onGuia: () => void;
  migas?: Miga[];
  decision: ReturnType<ReturnType<typeof useDecisions>["getDecision"]>;
  onDecision?: (next: ReturnType<ReturnType<typeof useDecisions>["getDecision"]>) => void;
  /** The referees have a section of their own: the summary doesn't add the embellishment line then. */
  conReferentes?: boolean;
  /** While the check runs: one live line in place of the summary. */
  enCurso?: ReactNode;
  /** Unfolds or folds how it was checked, from the end of the summary. */
  onFlujo?: () => void;
  flujoAbierto?: boolean;
  /** The flow itself, when unfolded. */
  flujo?: ReactNode;
}) {
  const perfil = usePerfil();
  const { job, candidate, revision } = perfil;
  const n = counts(perfil);
  const total = n.verified + n.partial + n.unverified + n.false;
  const titular =
    n.false > 0
      ? `${n.false} ${n.false === 1 ? "claim doesn't" : "claims don't"} hold up`
      : n.partial + n.unverified > 0
        ? `${n.partial + n.unverified} ${n.partial + n.unverified === 1 ? "claim still needs" : "claims still need"} confirming`
        : "Everything checks out";
  const tono = n.false > 0 ? "text-risk" : n.partial + n.unverified > 0 ? "text-review" : "text-ink";

  const pendientes = n.partial + n.unverified;

  return (
    <header className="mx-auto flex w-full max-w-[1360px] flex-col gap-4 px-4 pt-8 sm:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {migas ? (
          <MigaRuta pasos={migas} />
        ) : (
          <p className="text-[13px] text-muted">
            {job.company} › {job.role} › {candidate.name}
          </p>
        )}
        <span className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={onGuia} title="Pick, write and print the questions for the interview" className={btn2}>
            Interview questions <span className={`${num} text-muted`}>{nPreguntas}</span>
          </button>
          <button type="button" onClick={() => window.print()} title="Print the verification report, or save it as PDF" className={btn2}>
            Export PDF
          </button>
        </span>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
        <div className="flex min-w-0 max-w-4xl flex-col gap-3">
          <h1 className="text-[48px] font-semibold leading-[1.07] tracking-[-0.025em] max-lg:text-[40px] max-sm:text-[30px]">
            {candidate.name.replace(/\.$/, "")}. <span className={tono}>{titular}.</span>
          </h1>
          {enCurso ?? (
          <p className="text-[17px] leading-relaxed text-muted">
            Applied for <span className="text-ink">{job.role}</span>
            {candidate.location && ` from ${candidate.location}`} on {job.appliedOn}. We verified{" "}
            <span className="text-ink">
              {n.verified} of {total}
            </span>{" "}
            claims on the CV
            {n.false > 0 && (
              <>
                , <span className="text-risk">{n.false} {n.false === 1 ? "doesn't" : "don't"} hold up</span>
              </>
            )}
            {pendientes > 0 && (
              <>
                {n.false > 0 ? " and " : ", "}
                <span className="text-review">{pendientes} still {pendientes === 1 ? "needs" : "need"} confirming</span>
              </>
            )}
            .{" "}
            {!conReferentes && revision && <>Embellishment risk is {revision.riesgo}.</>}
            {onFlujo && (
              <>
                {" "}
                <button type="button" onClick={onFlujo} aria-expanded={flujoAbierto} className="text-accent hover:underline">
                  {flujoAbierto ? "Hide checking flow" : "See checking flow"} <span aria-hidden>{flujoAbierto ? "▴" : "▾"}</span>
                </button>
              </>
            )}
          </p>
          )}
        </div>
        {onDecision && (
          <div className="flex flex-col gap-1.5">
            <span className="text-[13px] text-muted">Your decision</span>
            <DecisionControl decision={decision} onChange={onDecision} />
          </div>
        )}
      </div>
      {flujo}
    </header>
  );
}

/* timeline */

function Timeline({ active, onStage, onEvent }: { active: string | null; onStage: (id: string) => void; onEvent: (checkId: string) => void }) {
  const { events, checks, stages, checkOrder, checkItem } = usePerfil();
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
              <span className="absolute top-1.5 h-5 rounded-[5px] border-2 border-dashed border-control-border" style={{ left: `${pct(s.claimed[0])}%`, width: `${pct(s.claimed[1]) - pct(s.claimed[0])}%` }} />
              {s.found && s.found[0] > s.claimed[0] && (
                <span className="absolute top-2 h-4 rounded-l-[2px] bg-review" style={{ left: `${pct(s.claimed[0])}%`, width: `${pct(s.found[0]) - pct(s.claimed[0])}%` }} />
              )}
              {s.found && <span className="absolute top-2 h-4 rounded-[4px] bg-ok" style={{ left: `${pct(s.found[0])}%`, width: `${pct(s.found[1]) - pct(s.found[0])}%` }} />}
              <span className="absolute top-2 flex h-4 items-center gap-0.5 pl-1.5" style={{ left: `${pct(s.found ? s.found[0] : s.claimed[0])}%` }}>
                {checkOrder
                  .filter((id) => checkItem[id] === s.id)
                  .map((id) => (
                    <span key={id} className={`h-2 w-2 rounded-full ring-2 ring-surface ${STATUS[checks[id].status].bar}`} title={`${checks[id].label}: ${STATUS[checks[id].status].label}`} />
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
          <span className="h-2.5 w-5 rounded-full border-2 border-dashed border-control-border" /> As claimed
        </div>
        <div className="flex items-center gap-1.5">
          <span className="h-2.5 w-5 rounded-full bg-ok" /> Verified
        </div>
        <div className="flex items-center gap-1.5">
          <span className="h-2.5 w-5 rounded-full bg-review" /> Not verified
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
            className={`rounded-[3px] px-0.5 text-left underline decoration-2 underline-offset-4 transition-colors duration-[120ms] ${st.mark} ${sel === id ? "bg-accent-tint" : "hover:bg-none-tint"}`}
          >
            {s.t}
            <sup className={`ml-0.5 font-semibold ${st.text}`}>{st.icon}</sup>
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
          className={`min-h-9 px-3 transition-colors duration-[120ms] ${mode === m ? "bg-ink font-semibold text-paper" : "font-medium text-muted hover:bg-none-tint hover:text-ink"}`}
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

/**
 * How sure we are of the verdict itself, in words first: a level, the figure, a bar, and what it rests on.
 * It is about the verdict ("Verified", "False"…), not about the candidate.
 */
function Seguridad({ check }: { check: Check }) {
  const c = check.confidence;
  const nivel = c >= 85 ? "High" : c >= 60 ? "Medium" : "Low";
  const tipos = [...new Set(check.sources.map((s) => s.kind.toLowerCase()))];
  const base = tipos.length ? `It rests on ${tipos.length === 1 ? `one kind of source: ${tipos[0]}` : `${tipos.length} kinds of source: ${tipos.join(", ")}`}.` : "No source backs it directly.";
  const veredicto = STATUS[check.status].label.toLowerCase();
  return (
    <div className="rounded-control bg-none-tint px-3.5 py-3">
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-semibold text-ink">How sure we are of this verdict</span>
        <span className="shrink-0 font-semibold text-ink">
          {nivel} <span className={`${num} font-normal text-muted`}>· {c}%</span>
        </span>
      </div>
      <div role="img" aria-label={`${c} out of 100`} className="mt-2 h-1.5 overflow-hidden rounded-full bg-rule">
        <div className="h-full rounded-full bg-ink" style={{ width: `${c}%` }} />
      </div>
      <p className="mt-2 text-[13px] text-muted">
        {nivel === "High" ? `We are confident it is ${veredicto}.` : nivel === "Medium" ? `It is probably ${veredicto}, but worth a question in the interview.` : `The evidence is thin: treat “${veredicto}” as a first guess.`} {base}
      </p>
    </div>
  );
}

function HowWeChecked({ check }: { check: Check }) {
  return (
    <div className="space-y-4 text-sm">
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
      {check.confidence > 0 && <Seguridad check={check} />}
      <div>
        <div className={`mb-1 ${etiquetaSeccion}`}>How we checked</div>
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
    <div className="mt-3 flex items-start gap-2 border-t border-dashed border-rule pt-3 text-[13px]">
      <span className="flex-1 pt-0.5">
        <span className="font-semibold">Ask: </span>
        {q}
      </span>
      <button
        onClick={() => guide.toggle(id)}
        aria-pressed={on}
        aria-label={on ? "Remove from the interview questions" : "Add to the interview questions"}
        title={on ? "In your interview guide. Click to remove" : "Add to interview guide"}
        className={`inline-flex h-9 shrink-0 items-center justify-center rounded-control px-3 text-[12.5px] font-semibold transition-colors duration-[120ms] ${on ? "bg-ink text-paper hover:bg-accent-hover" : "border border-control-border text-ink hover:bg-side"}`}
      >
        {on ? "✓ In your questions" : "+ Add to interview"}
      </button>
    </div>
  );
}

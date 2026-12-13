import type { ReactNode } from 'react';
import { Scene, useScene } from 'beatdeck';
import { Step, Top } from '../parts';
import { Beads, useLoop, type BeadRun } from './04-Beads';

/**
 * The engine drawn like the app draws it (FlujoVerificacion: a canvas of steps with the claims travelling between
 * them), with the two steps the agent does framed as one. Text comes from that component and from slide 3.
 */
const Ico = ({ children }: { children: ReactNode }) => (
  <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="square" aria-hidden>{children}</svg>
);
const ICON = {
  cv: <Ico><path d="M6 3h8l4 4v14H6z" /><path d="M14 3v4h4" /><path d="M9 12h6M9 15h6M9 18h3" /></Ico>,
  code: <Ico><path d="m8 7-5 5 5 5M16 7l5 5-5 5" /></Ico>,
  web: <Ico><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18" /></Ico>,
  net: <Ico><circle cx="8" cy="9" r="3" /><circle cx="16.5" cy="10" r="2.5" /><path d="M3 20c0-3 2.2-5 5-5s5 2 5 5M14.5 15.3c2.8 0 5 1.6 5 4.7" /></Ico>,
  chat: <Ico><path d="M4 5h16v11H10l-4 3.5V16H4z" /><path d="M8 9.5h8M8 12.5h5" /></Ico>,
};

function Node({ icons, title, children, note, on, delay }: { icons: ReactNode; title: string; children: ReactNode; note: string; on: boolean; delay: number }) {
  return (
    <Step on={on} delay={delay} className="node">
      <span className="chip">{icons}</span>
      <p className="t">{title}</p>
      <div className="d">{children}</div>
      <p className="note">{note}</p>
    </Step>
  );
}

const Edge = ({ label, on, delay, run, t }: { label: string; on: boolean; delay: number; run: BeadRun; t: number | null }) => (
  <Step on={on} delay={delay} className="edge"><span className="pill">{label}</span><Beads run={run} t={t} /></Step>
);

function Solution_() {
  const { here, b } = useScene();
  // The claims flow between the steps for as long as the scene is up.
  const t = useLoop(here);
  return (
    <section className="slide s-solution">
      <Top right="2 · Solution" />
      <h2>
        <Step on={here} as="span" style={{ display: 'block' }}>Records first. Then the RefCheck agent.</Step>
        <Step on={here} delay={160} as="span" className="second">It searches and asks people on its own.</Step>
      </h2>

      <div className="canvas">
        <Node on={here} delay={420} icons={ICON.cv} title="CV read" note="Critical ones marked">Claude reads the CV into claims, one per checkable fact.</Node>
        <Edge on={here} delay={560} label="all" run="all" t={t} />
        <Node on={here} delay={640} icons={ICON.code} title="Our records" note="Code, no AI">Every claim against employer records and public registries.</Node>
        <Edge on={here} delay={780} label="unsettled" run="unsettled" t={t} />
        <Step on={here} delay={860} className="agent">
          <p className="agent-tag"><span className="dot" />RefCheck agent · works on its own</p>
          <div className="agent-row">
            <Node on={here} delay={900} icons={<>{ICON.web}{ICON.net}</>} title="Verification" note="Keeps every source">Searches the web and the Nova network for evidence.</Node>
            <Edge on={here} delay={1040} label="still open" run="open" t={t} />
            <Node on={here} delay={1120} icons={ICON.chat} title="Referees" note="Never the current employer">Finds people who worked with them and asks, by chat or voice.</Node>
          </div>
        </Step>
        <Edge on={here} delay={1260} label="all" run="result" t={t} />
        <Step on={here} delay={1340} className="node result">
          <span className="chip"><span className="dot" /></span>
          <p className="t">Result</p>
          <div className="d states">
            <span className="state ok">Verified</span>
            <span className="state risk">False</span>
            <span className="state none">Not verified</span>
          </div>
          <p className="note">Evidence on every line</p>
        </Step>
      </div>

      <Step on={here && b >= 1} className="strip">
        <p><strong>Nobody does the chasing.</strong> The agent finds the referees, writes to them and reads their answers.</p>
        <p><strong>Nothing on trust.</strong> Every verdict carries a record, a source or a person.</p>
        <p className="speed"><span className="big">~15 s</span><span>to a first verdict<sup className="src">2</sup>, not 2 to 5 days per finalist<sup className="src">1</sup></span></p>
      </Step>

      <Step on={here} delay={300} as="p" className="sources">
        1 · Our estimate, business model &nbsp; 2 · Measured in the app on sample CVs: rules check plus Claude&apos;s reading
      </Step>
    </section>
  );
}

/** 04 SOLUTION: the verification flow as the app shows it, the agent's two steps framed as one. */
export const Solution = () => <Scene index={3}><Solution_ /></Scene>;

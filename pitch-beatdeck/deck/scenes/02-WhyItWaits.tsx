import { useEffect, useState } from 'react';
import { flags, reducedMotion } from 'beatdeck';

/**
 * Beat 2.4, "why the check waits", as one self-contained animation:
 * left, a CV writes itself line by line until it copies the job ad, and copies of it pile up behind;
 * right, the reference check travels down the hiring stages until it sits on the last round.
 * It plays only when the speaker arrives going forward; any other arrival (back, URL, capture, reduced motion)
 * shows the settled end state, so the beat renders the same from `#2.4` alone.
 */

// Example lines of a job ad. Illustrative copy, not a claim.
const AD = ['6+ years in Go', 'Led a team of 5', 'Kubernetes and AWS', 'Payments experience', 'English and Spanish'];
const STAGES = ['Applied', 'AI screen', 'Shortlist', 'Interviews', 'Final round'];

// Timeline, in ms after the beat is entered.
const LINE_AT = (i: number) => 900 + i * 420;
const LINE_MS = 340;
const COPIES_AT = LINE_AT(AD.length - 1) + LINE_MS + 150;
const MOVE_AT = COPIES_AT + 500;
const MOVE_MS = 1700;
const END = MOVE_AT + MOVE_MS + 100;

const ROW_H = 64;

const ramp = (t: number, at: number, ms: number) => Math.min(1, Math.max(0, (t - at) / ms));
const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

/** Milliseconds since `entry` while `run` holds; Infinity (the settled state) otherwise. Stops at `end`. */
export function useClock(run: boolean, entry: number, end = END) {
  const [t, setT] = useState(run ? 0 : Infinity);
  useEffect(() => {
    if (!run) {
      setT(Infinity);
      return;
    }
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const e = now - start;
      setT(e);
      if (e < end) raf = requestAnimationFrame(tick);
      else setT(Infinity);
    };
    setT(0);
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [run, entry, end]);
  return t;
}

export function WhyItWaits({ play, entry }: { play: boolean; entry: number }) {
  const t = useClock(play && !flags.capture && !reducedMotion.get(), entry);
  const copies = ramp(t, COPIES_AT, 400);
  const move = easeInOut(ramp(t, MOVE_AT, MOVE_MS));
  const pillRow = move * (STAGES.length - 1);
  const arrived = move >= 1;

  return (
    <div className="why">
      <div className="panel why-ad">
        <p className="col-text">Candidates use AI to find jobs, write CVs and apply. Each CV matches the job ad, word for word.</p>
        <div className="mirror">
          <div className="sheet">
            <p className="sheet-label">Job ad</p>
            <p className="sheet-title">Senior Backend Engineer</p>
            {AD.map((line, i) => (
              <p key={line} className="sheet-line">
                <mark style={{ backgroundColor: `rgba(0,102,204,${0.12 * ramp(t, LINE_AT(i) + LINE_MS, 150)})` }}>{line}</mark>
              </p>
            ))}
          </div>
          <div className="pile">
            {[2, 1].map((k) => (
              <div key={k} className="sheet ghost" style={{ transform: `translate(${k * 16}px, ${-k * 16}px)`, opacity: copies * (1 - k * 0.3) }} />
            ))}
            <div className="sheet">
              <p className="sheet-label">CV</p>
              <p className="sheet-title">Senior Backend Engineer</p>
              {AD.map((line, i) => {
                const chars = Math.round(line.length * ramp(t, LINE_AT(i), LINE_MS));
                return (
                  <p key={line} className="sheet-line">
                    <mark style={{ backgroundColor: `rgba(0,102,204,${0.12 * ramp(t, LINE_AT(i) + LINE_MS, 150)})` }}>{line.slice(0, chars)}</mark>
                  </p>
                );
              })}
            </div>
            <p className="pile-note" style={{ opacity: copies }}>×11,000 a minute</p>
          </div>
        </div>
      </div>

      <div className="panel why-check">
        <p className="col-text">Nobody can phone references for all of them, so the check waits for the final interviews, after the shortlist is made.</p>
        <ol className="stages">
          {STAGES.map((name, i) => {
            const passed = i < STAGES.length - 1 && pillRow > i + 0.5;
            return (
              <li key={name} style={{ height: ROW_H }}>
                <span className="stage-name">{name}</span>
                <span className="state none stage-state" style={{ opacity: passed ? 1 : 0 }}>Not checked</span>
              </li>
            );
          })}
          <li className="check-pill" style={{ transform: `translateY(${pillRow * ROW_H}px)` }}>
            <span className={`state ${arrived ? 'risk' : ''}`}>Reference check</span>
          </li>
        </ol>
      </div>
    </div>
  );
}

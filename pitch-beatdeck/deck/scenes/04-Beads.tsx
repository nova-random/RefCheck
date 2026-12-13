import { useEffect, useState } from 'react';
import { flags, reducedMotion } from 'beatdeck';

/**
 * The claims travelling between the steps, as the app's checking flow draws them (FlujoVerificacion: one bead per
 * claim along a connection, in the colour of how it ended). Here one illustrative CV of 12 claims, on a loop:
 * the records settle 6, the agent's search 3, the referees the last 3; then all 12 reach the result.
 * Nothing is drawn in capture or reduced motion, so every arrival at the beat looks the same.
 */

const OK = 'var(--ok)';
const RISK = 'var(--risk)';
const NONE = 'var(--none)';
const OPEN = 'var(--review)';
const CLAIM = 'var(--ink)';

const TRAVEL = 900;
const GAP = 230;
const FIRST = 1900; // after the nodes have come in
const CYCLE = 9800;

/** Which claims travel along each connection, and when the first one leaves (ms into the cycle). */
export const BEADS = {
  all: { at: 0, colors: Array(12).fill(CLAIM) as string[] },
  unsettled: { at: 2700, colors: Array(6).fill(OPEN) as string[] },
  open: { at: 4300, colors: Array(3).fill(OPEN) as string[] },
  result: { at: 5400, colors: [OK, OK, RISK, OK, OK, NONE, OK, RISK, OK, OK, RISK, OK] },
};
export type BeadRun = keyof typeof BEADS;

/** Milliseconds into the loop while `on`; null when nothing should move. */
export function useLoop(on: boolean) {
  const [t, setT] = useState<number | null>(null);
  useEffect(() => {
    if (!on || flags.capture || reducedMotion.get()) {
      setT(null);
      return;
    }
    const start = performance.now() + FIRST;
    let raf = 0;
    const tick = (now: number) => {
      const e = now - start;
      setT(e < 0 ? -1 : e % CYCLE);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [on]);
  return t;
}

export function Beads({ run, t }: { run: BeadRun; t: number | null }) {
  if (t === null || t < 0) return null;
  const { at, colors } = BEADS[run];
  return (
    <>
      {colors.map((c, i) => {
        const p = (t - at - i * GAP) / TRAVEL;
        if (p <= 0 || p >= 1) return null;
        const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
        const o = p < 0.15 ? p / 0.15 : p > 0.85 ? (1 - p) / 0.15 : 1;
        return <span key={i} className="bead" style={{ left: `calc(${e * 100}% - ${e * 14}px)`, background: c, opacity: o }} />;
      })}
    </>
  );
}

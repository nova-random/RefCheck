import { CountUp, flags, reducedMotion } from 'beatdeck';
import { useClock } from './02-WhyItWaits';

/**
 * Beat "now: 11,000" as one self-contained animation: CVs land in random order, faster and faster, until they
 * cover the stage, while the figure counts up over them. Plays only when arrived at going forward; otherwise the
 * stage is shown full and the figure settled.
 */

const COLS = 15;
const ROWS = 4;
const STEP_X = 111;
const STEP_Y = 142;
const FLOOD_MS = 2600;
const START = 300;

// A fixed pseudo-random order, so every run (and every capture) is the same.
const order = (i: number) => {
  const x = Math.sin(i * 12.9898 + 4.1414) * 43758.5453;
  return x - Math.floor(x);
};
const lineW = (i: number, k: number) => 55 + order(i * 7 + k) * 45;

export function Flood({ play, entry }: { play: boolean; entry: number }) {
  const run = play && !flags.capture && !reducedMotion.get();
  const t = useClock(run, entry, START + FLOOD_MS + 400);

  return (
    <div className="flood">
      {Array.from({ length: COLS * ROWS }).map((_, i) => {
        // Accelerating arrivals: few at first, then a rush.
        const at = START + Math.pow(order(i), 0.55) * FLOOD_MS;
        const a = Math.min(1, Math.max(0, (t - at) / 180));
        return (
          <div
            key={i}
            className="mini-cv"
            style={{ left: (i % COLS) * STEP_X, top: Math.floor(i / COLS) * STEP_Y, opacity: a, transform: `translateY(${(1 - a) * -20}px)` }}
          >
            <i className="n" />
            <i className="r" />
            {[0, 1, 2, 3, 4].map((k) => (
              <i key={k} style={{ width: `${lineW(i, k)}%` }} />
            ))}
          </div>
        );
      })}
      <div className="flood-card">
        <p className="state risk">Now</p>
        <div className="figure">
          <CountUp className="big" value={11000} from={run ? 0 : undefined} entry={run ? entry : undefined} ms={FLOOD_MS} delay={START} ease="power1.in" locale="en-US" />
          <span className="unit">applications a minute<br />on LinkedIn, up 45% in a year<sup className="src">1</sup></span>
        </div>
      </div>
    </div>
  );
}

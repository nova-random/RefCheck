import { Scene, useScene } from 'beatdeck';
import { Step, Top } from '../parts';
import { Flood } from './02-Flood';
import { WhyItWaits } from './02-WhyItWaits';

function Problem_() {
  const { here, b, entry, dir } = useScene();
  // Both animations play only when the speaker arrives at them going forward; any other way shows them settled.
  const forward = dir === 'forward';
  return (
    <section className="slide s-problem">
      <Top right="1 · Problem" />
      <h2>
        <Step on={here} as="span" style={{ display: 'block' }}>Every CV looks perfect.</Step>
        <Step on={here && b >= 1} as="span" className="second">Nobody checks if it&apos;s true until the last round.</Step>
      </h2>
      <div className="problem-body">
        <Step on={here && b === 2} className="problem-layer">
          <Flood play={here && b === 2 && forward} entry={entry} />
        </Step>
        <Step on={here && b >= 3} className="problem-layer">
          <WhyItWaits play={here && b === 3 && forward} entry={entry} />
        </Step>
      </div>
      <Step on={here && b >= 2} as="p" className="sources">1 · LinkedIn data, reported by The New York Times, 21.06.2025</Step>
    </section>
  );
}

/** 02 PROBLEM: every CV looks perfect; the flood of applications; why the check waits (both animated). */
export const Problem = () => <Scene index={1}><Problem_ /></Scene>;

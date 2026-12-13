import { Scene, useScene } from 'beatdeck';
import { Step, Top } from '../parts';
import { Flow } from './Flow';

function Next_() {
  const { here } = useScene();
  return (
    <section className="slide s-next">
      <Top right="3 · Business case" />
      <h2>
        <Step on={here} as="span" style={{ display: 'block' }}>We are looking for three pilot employers.</Step>
        <Step on={here} delay={160} as="span" className="second">Spanish companies with 250 to 999 staff that want to check their next hires.</Step>
      </h2>
      <Step on={here} delay={320} className="flow-wrap">
        <Flow run={here} />
        <p className="sources">The animation of the app's sign-in page. Sample data.</p>
      </Step>
    </section>
  );
}

/** 08 NEXT: the ask, over the product running by itself. */
export const Next = () => <Scene index={7}><Next_ /></Scene>;

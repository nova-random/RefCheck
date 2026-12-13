import { Scene, useScene } from 'beatdeck';
import { config } from '../deck.config';
import { Mark, Step, Top } from '../parts';

function Open_() {
  const { here, b } = useScene();
  return (
    <>
      {/* 01.1 standby: the name, marked the way the product marks a verified line of a CV */}
      <div className="standby" style={{ opacity: here && b === 0 ? 1 : 0, transition: 'opacity 320ms ease' }}>
        <div className="wordmark">
          <Mark size={150} />
          <span className="name">Ref<span className="checked">Check<svg className="tick" viewBox="0 0 24 24" aria-hidden><path d="M4 12.5l5 5L20 6" /></svg></span></span>
        </div>
      </div>

      <section className="slide s-title">
        <Step on={here && b >= 1}><Top right={config.event} /></Step>
        <div className="body">
          <Step on={here && b >= 1} delay={120}><h1>Check every line of a CV before the interview.</h1></Step>
          <Step on={here && b >= 2} as="p" className="sub">
            We check each job against employer records, and ask a former colleague when no record can settle it.
          </Step>
        </div>
      </section>
    </>
  );
}

/** 01 OPEN: standby, the promise, how. */
export const Open = () => <Scene index={0}><Open_ /></Scene>;

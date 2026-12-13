import { CountUp, Scene, useScene } from 'beatdeck';
import { Step, Top } from '../parts';

function Problem_() {
  const { here, b, entry, dir } = useScene();
  // The figure counts up only when the speaker arrives at it going forward; any other way shows it settled.
  const counting = here && b === 3 && dir === 'forward';
  return (
    <section className="slide s-problem">
      <Top right="1 · Problem" />
      <h2>
        <Step on={here} as="span" style={{ display: 'block' }}>Every CV looks perfect.</Step>
        <Step on={here && b >= 1} as="span" className="second">Nobody checks if it&apos;s true until the last round.</Step>
      </h2>
      <div className="then-now">
        <Step on={here && b >= 2}>
          <div className="panel then">
            <p className="state none">Then</p>
            <p className="col-text">A job got a manageable pile of applications.</p>
            <p className="col-text">The recruiter phoned a former boss to check what the CV said.</p>
          </div>
        </Step>
        <Step on={here && b >= 3}>
          <div className="panel now">
            <p className="state risk">Now</p>
            <div className="figure">
              <CountUp className="big" value={11000} from={counting ? 0 : undefined} entry={counting ? entry : undefined} ms={1400} delay={500} locale="en-US" />
              <span className="unit">applications a minute on LinkedIn, up 45% in a year<sup className="src">1</sup></span>
            </div>
            <Step on={here && b >= 4} as="p" className="col-text">
              Candidates use AI to find jobs, write CVs and apply. Each CV matches the job ad, word for word.
            </Step>
            <Step on={here && b >= 4} delay={160} as="p" className="col-text">
              Nobody can phone references for all of them, so the check waits for the final interviews, after the shortlist is made.
            </Step>
          </div>
        </Step>
      </div>
      <Step on={here && b >= 3} as="p" className="sources">1 · LinkedIn data, reported by The New York Times, 21.06.2025</Step>
    </section>
  );
}

/** 02 PROBLEM: every CV looks perfect; then and now. */
export const Problem = () => <Scene index={1}><Problem_ /></Scene>;

import { Scene, useScene } from 'beatdeck';
import { Step, Top } from '../parts';

/**
 * A consulting-style exhibit: the title states the finding with its number, one chart proves it (grey for context,
 * the accent for our figure, values on the bars), the takeaway sits on the right third, sources bottom left.
 * Only sources from 2025 on. The chart is our arithmetic and says so: 105 checks × 1 h × €24.99; Starter plan €99 × 12; the same with 30% off.
 */
const BARS = [
  { label: 'By hand', how: <>70 hires × 1.5 finalists × 1 hour of calls × €24.99 an hour<sup className="src">2</sup></>, value: '€2,600', note: '105 hours a year', w: '100%', cls: 'hand', beat: 0 },
  { label: 'RefCheck, Starter plan', how: <>€99 a month × 12, up to 180 CVs a year</>, value: '€1,190', note: '−54%', w: '46%', cls: 'rc', beat: 1 },
  { label: 'RefCheck, sharing records', how: <>The same plan with 30% off</>, value: '€830', note: '−68%', w: '32%', cls: 'rc', beat: 1 },
];

function Cost_() {
  const { here, b } = useScene();
  return (
    <section className="slide s-cost">
      <Top right="3 · Business case" />
      <h2>
        <Step on={here} as="span" style={{ display: 'block' }}>Reference checks by hand cost a mid-size firm €2,600 a year.</Step>
        <Step on={here && b >= 1} as="span" className="second">RefCheck does it for €830 to €1,190.</Step>
      </h2>

      <div className="cost-grid">
        <div className="chart">
          <Step on={here} delay={300} as="p" className="chart-title">Yearly cost of checking 105 finalists, company of 450<sup className="src">1</sup></Step>
          {BARS.map((r, i) => (
            <Step key={r.label} on={here && b >= r.beat} delay={r.beat ? 150 + (i - 1) * 260 : 420} className="bar-row">
              <p className="bl"><strong>{r.label}</strong>{r.how}</p>
              <div className="track"><span className={`bar ${r.cls}`} style={{ width: r.w }} /><span className="bv"><strong>{r.value}</strong>{r.note}</span></div>
            </Step>
          ))}
        </div>

        <Step on={here && b >= 2} className="callout">
          <p className="label">Why it matters more than the hours</p>
          <div className="kpi"><span className="v">53%</span><span className="l">of HR leaders say checking work history against trusted records is a gap in their fraud checks<sup className="src">3</sup></span></div>
          <div className="kpi"><span className="v">24%</span><span className="l">of applicants admit they lied on their CV<sup className="src">4</sup></span></div>
          <div className="kpi"><span className="v">€9,800</span><span className="l">paid in labour cost for a hire that fails after three months<sup className="src">5</sup></span></div>
        </Step>
      </div>

      <Step on={here} delay={300} as="p" className="sources">
        Source: 1 · Team analysis &nbsp; 2 · INE, labour cost survey, Q2 2025 &nbsp; 3 · Checkr, 1,000 senior HR leaders, 2026 &nbsp; 4 · Resume Builder, 2025 &nbsp; 5 · Team analysis: 3 months × €3,257 (INE, Q2 2025)
      </Step>
    </section>
  );
}

/** 06 COST: what validating by hand costs HR in a year, and the same year with RefCheck. */
export const Cost = () => <Scene index={5}><Cost_ /></Scene>;

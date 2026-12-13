import { Scene, useScene } from 'beatdeck';
import { Step, Top } from '../parts';

/**
 * Pay as you go and three subscription plans, and why they cost what they cost. Plans are a proposal of 13.12 (not in the source deck).
 * Per-CV prices are plan price ÷ CVs included. Market = firms × the plan that fits them × 12 (team analysis).
 */
const PLANS = [
  { name: 'Pay as you go', cvs: 'Any', price: '—', per: '€10.00', who: 'No commitment' },
  { name: 'Starter', cvs: '15', price: '€99', per: '€6.60', who: '50 to 249 staff' },
  { name: 'Team', cvs: '50', price: '€249', per: '€4.98', who: '250 to 999 staff', hot: true },
  { name: 'Scale', cvs: '150', price: '€599', per: '€3.99', who: '1,000+ staff and agencies' },
];

/** Unit P&L of one CV on the Team plan: vendors' list prices, our volume assumptions (not measured), USD 1:1. */
const PL = [
  { name: 'Revenue', how: '€249 ÷ 50 CVs', v: '€4.98', cls: 'rev' },
  { name: 'Claude reads the CV', how: '15k tokens in, 5k out', v: '−€0.16', src: 2 },
  { name: 'RefCheck agent', how: 'Half the CVs · 150k in, 10k out', v: '−€0.40', src: 2 },
  { name: 'Voice call to a referee', how: 'One in five · 5 min at $0.08', v: '−€0.08', src: 3 },
  { name: 'Email, hosting, database', how: 'Allowance', v: '−€0.10' },
  { name: 'Gross margin', how: '85% of revenue', v: '€4.24', cls: 'tot' },
];

function Business_() {
  const { here, b } = useScene();
  return (
    <section className="slide s-business">
      <Top right="3 · Business case" />
      <h2>
        <Step on={here} as="span" style={{ display: 'block' }}>A monthly plan, priced below the cost of checking by hand.</Step>
        <Step on={here && b >= 1} as="span" className="second">€4 to €7 a CV, against €25 of recruiter time<sup className="src">1</sup>.</Step>
      </h2>

      <div className="cost-grid">
        <div className="chart">
          <Step on={here} delay={300} className="ptable">
            <div className="prow phead"><span>Plan</span><span>CVs a month</span><span>Price a month</span><span>Per CV</span><span>Built for</span></div>
            {PLANS.map((p) => (
              <div key={p.name} className={`prow${p.hot ? ' is-hot' : ''}`}>
                <span className="pn">{p.name}</span><span>{p.cvs}</span><span className="pp">{p.price}</span><span>{p.per}</span><span className="pw">{p.who}</span>
              </div>
            ))}
          </Step>
          <Step on={here} delay={460} as="p" className="pnote">
            <strong>How the prices are built:</strong> €10 is 40% of the €25 a check costs by hand<sup className="src">1</sup>. The plans take a third, a half and 60% off that: €100, €250 and €600 a month, less one euro.
          </Step>
          <Step on={here} delay={520} as="p" className="pnote">
            <strong>30% off any plan</strong> for employers that share their staff records.
          </Step>
        </div>

        <Step on={here && b >= 1} className="callout">
          <p className="label">Why this price: one CV on Team</p>
          <div className="mini">
            {PL.map((l) => (
              <div key={l.name} className={`mrow ${l.cls ?? ''}`}>
                <span className="mn">{l.name}<small>{l.how}{l.src && <sup className="src">{l.src}</sup>}</small></span>
                <span className="mv">{l.v}</span>
              </div>
            ))}
          </div>
        </Step>
      </div>

      <Step on={here && b >= 2} className="mstrip">
        <p className="label">Market</p>
        <p><strong>$7.2B</strong> spent on employment screening worldwide<sup className="src">4</sup></p>
        <p><strong>€0.67B</strong> in the EU<sup className="src">5</sup></p>
        <p><strong>€67M</strong> in Spain<sup className="src">5</sup></p>
        <p><strong>€3M</strong> target, year 3</p>
      </Step>

      <Step on={here} delay={300} as="p" className="sources">
        Source: team analysis; volumes are assumptions. 1 · One hour at €24.99 (INE, Q2 2025) &nbsp; 2 · Claude Opus 5.5 price list &nbsp; 3 · ElevenLabs Agents, 2026 &nbsp; 4 · Fortune Business Insights, 2025 value, +7.3% a year &nbsp; 5 · Firms of 50+ and agencies × their plan; EU = Spain × 10 by employment (Eurostat, INE, Q3 2025); target = 5% of €60M
      </Step>
    </section>
  );
}

/** 07 BUSINESS: the plans, why they cost that, the market. */
export const Business = () => <Scene index={6}><Business_ /></Scene>;

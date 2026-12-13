import { Scene, useScene } from 'beatdeck';
import { Step, Top } from '../parts';

/**
 * Quotes from the hackathon survey (kit: json/respuestas.json), translated from Spanish. The id and the question
 * of each one are in scenes.ts; the original wording is in docs/CONTENT-AUDIT.md. Attributed by role and city,
 * as the challenge brief does.
 */
const CANDIDATES = [
  { q: 'I asked AI to turn my medical CV into a corporate one. It made up things I have never done, like “project leadership”.', who: 'Family doctor, Madrid' },
  { q: <>It <em>inflated</em> my CV so much I was embarrassed to send it.</>, who: 'QA automation engineer, Bilbao' },
];
const RECRUITERS = [
  { q: 'Out of every ten cover letters I get, eight are from ChatGPT.', who: 'Talent acquisition manager, Valencia' },
  { q: <>Posting the job: <em>lots of CVs, little quality</em>.</>, who: 'CTO, Madrid' },
];

const Quote = ({ q, who }: { q: React.ReactNode; who: string }) => (
  <figure className="panel quote">
    <blockquote>“{q}”</blockquote>
    <figcaption>{who}</figcaption>
  </figure>
);

function Voices_() {
  const { here, b } = useScene();
  return (
    <section className="slide s-voices">
      <Top right="1 · Problem" />
      <h2>
        <Step on={here} as="span" style={{ display: 'block' }}>They say it themselves.</Step>
        <Step on={here} delay={160} as="span" className="second">Candidates and recruiters in the hackathon survey<sup className="src">1</sup>.</Step>
      </h2>
      <div className="voices">
        <div className="col">
          <Step on={here && b >= 1} as="p" className="state none">Candidates</Step>
          {CANDIDATES.map((c, i) => <Step key={c.who} on={here && b >= 1} delay={120 + i * 160}><Quote {...c} /></Step>)}
        </div>
        <div className="col">
          <Step on={here && b >= 2} as="p" className="state none">Recruiters</Step>
          {RECRUITERS.map((c, i) => <Step key={c.who} on={here && b >= 2} delay={120 + i * 160}><Quote {...c} /></Step>)}
        </div>
      </div>
      <Step on={here && b >= 3}>
        <div className="panel stat">
          <span className="big">24%</span>
          <span className="txt">of job applicants admit they lied on their CV. Most often about <strong>years of experience</strong> (38%), skills (34%) and <strong>how long they held each job</strong> (32%)<sup className="src">2</sup>.</span>
        </div>
      </Step>
      <Step on={here} delay={300} as="p" className="sources">
        1 · Nova hackathon survey, 200 professionals in Spain; quotes translated from Spanish
        <Step on={here && b >= 3} as="span" style={{ display: 'inline-block' }}>&nbsp; 2 · Resume Builder survey of 2,000 U.S. job applicants, January 2025</Step>
      </Step>
    </section>
  );
}

/** 03 VOICES: the problem in the words of the people in the hackathon data, then one outside figure. */
export const Voices = () => <Scene index={2}><Voices_ /></Scene>;

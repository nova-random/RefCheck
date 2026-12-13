import type { SceneDef } from 'beatdeck';

/**
 * The talk's beat map: scenes → beats. One click = one beat.
 * `ref` = where it comes from in the source (reference/pitch-source.html), `source` = what the source says,
 * `note` = speaker cue (the presenter view shows all three; the audience never does).
 */
export const SCENES: SceneDef[] = [
  {
    id: '01', title: 'OPEN',
    beats: [
      { name: 'standby', note: 'The name, checked like a line of a CV, while people sit down. The first click starts the pitch.' },
      { name: 'promise', ref: 'slide 1', source: 'Check every line of a CV before the interview.' },
      { name: 'how', ref: 'slide 1', source: 'We check each job against employer records, and ask a former colleague when no record can settle it.' },
    ],
  },
  {
    id: '02', title: 'PROBLEM',
    beats: [
      { name: 'every CV looks perfect', ref: 'slide 2' },
      { name: 'nobody checks', ref: 'slide 2', source: 'Nobody checks them until the last round.', note: 'Reworded on 13.12: CVs are screened early, but whether they are true is not checked until the end.' },
      { name: 'now: 11,000', auto: true, ref: 'slide 2 · problem video (13.12)', source: '11,000 applications a minute on LinkedIn, up 45% in a year (NYT, 21.06.2025).', note: 'CVs flood the stage while the figure counts up, about 3 s. Wait for it. The "then" beat was cut on 13.12.' },
      { name: 'why the check waits', auto: true, ref: 'slide 2 · problem video (13.12)', source: 'Each CV matches the job ad, word for word. The check waits for the final interviews.', note: 'Plays by itself for about 6 s: a CV copies the ad line by line, then the reference check slides down to the final round. Let it land.' },
    ],
  },
  {
    id: '03', title: 'VOICES',
    beats: [
      { name: 'they say it themselves', ref: 'new scene (13.12)', note: 'Quotes come from the hackathon survey (json/respuestas.json), translated from Spanish.' },
      { name: 'candidates', ref: 'R051 p20_detalle · R025 p20_detalle', source: "R051: Le pedí que me pasara el CV de médico a formato de empresa. Me inventó cosas que no he hecho nunca, tipo 'liderazgo de proyectos'. · R025: Me lo infló tanto que me daba vergüenza mandarlo." },
      { name: 'recruiters', ref: 'R157 p21_detalle · R022 p13_que_has_probado', source: 'R157: En las candidaturas, de cada diez cartas ocho son de ChatGPT. · R022: Publicar ofertas: muchos CVs, poca calidad.' },
      { name: '24% lied on their CV', ref: 'Resume Builder, January 2025', source: '24% of job seekers have lied on their resume. Years of experience 38%, skills and abilities 34%, lengths of positions held 32%. 2,000 U.S. residents who had applied for a job, Pollfish.' },
    ],
  },
  {
    id: '04', title: 'SOLUTION',
    beats: [
      { name: 'the flow, as the app draws it', auto: true, ref: 'slide 3 · app: FlujoVerificacion', source: 'CV read into claims; our records by code (employer records, public registries); a verification agent on the web and the Nova network for what the records could not settle, keeping every source; critical claims still open go to people who worked with the candidate, never the current company, by chat or voice; result.', note: 'Point at the blue frame: those two steps are the RefCheck agent, on its own. The dots are claims of one sample CV, on a loop (as on the candidate page): no need to wait for them.' },
      { name: 'what that buys', auto: true, ref: 'slide 3', source: 'A first verdict in about 15 seconds, not 2 to 5 days per finalist. A verdict for every line, the record behind it, and who can confirm it.', note: 'Nobody chases referees; every verdict carries its evidence.' },
    ],
  },
  {
    id: '05', title: 'DEMO',
    beats: [
      { name: 'RefCheck inside the assistant', ref: 'slide 4 · app: MCP tool list', note: 'Switch to the live demo after the next click. This screen stays up behind it.' },
      { name: 'stack and sources', ref: 'slide 4' },
    ],
  },
  {
    id: '06', title: 'COST',
    beats: [
      { name: 'by hand: €2,600 a year', ref: 'new · team analysis', source: 'Our estimate: 450 staff, 70 hires, 1.5 finalists each = 105 checks × 1 hour (assumption) × €24.99 per hour worked (INE, Q2 2025) = €2,624.', note: 'Read the sum under the bar: one hour per finalist is our assumption.' },
      { name: 'RefCheck: €830 to €1,190', ref: 'new · plans', source: 'Starter plan €99 × 12 = €1,188 (−54%), covers 180 CVs a year; with 30% off for sharing records €832 (−68%).', note: 'Same finalists, a plan instead of an hour of calls each.' },
      { name: 'why it matters more than the hours', ref: 'new · sources from 2025 on', source: 'Checkr 2026 (1,000 senior HR leaders): 53% name cross-verification of candidate claims against trusted records as a gap. Resume Builder 2025: 24% lied on their CV. 3 × €3,256.54 monthly labour cost (INE, Q2 2025) = €9,770.' },
    ],
  },
  {
    id: '07', title: 'BUSINESS',
    beats: [
      { name: 'pay as you go and three monthly plans', ref: 'new · proposal of 13.12', source: 'Price rule: list price per CV = 40% of the €24.99 a check costs by hand = €10 (the 40% is our choice: the customer keeps 60% of the saving). Volume discounts of 1/3, 1/2 and 60%: 15 × €6.67 = €100, 50 × €5 = €250, 150 × €4 = €600, each shown less one euro. Pay as you go €10 a CV, no commitment. Starter €99, 15 CVs a month; Team €249, 50; Scale €599, 150. 30% off for employers that share staff records. Replaces the per-scan ladder of the source (€39 to €3.90).' },
      { name: 'why this price: P&L of one CV', ref: 'new · team analysis', source: 'Revenue €249 ÷ 50 = €4.98. Claude Opus 5.5 at $4 / $20 per million: 15k in + 5k out = $0.16. Agent on half the CVs: $0.80 × 0.5 = $0.40. ElevenLabs Agents $0.08 a minute × 5 minutes × one CV in five = $0.08. Allowance €0.10. Margin €4.24 = 85%. USD 1:1; volumes are assumptions. €25 = one hour at €24.99 (INE, Q2 2025). €4–7 per CV = plan price ÷ CVs included. Cost per CV €0.74 on average, built on scene 08.' },
      { name: 'market', ref: 'new · team analysis', source: 'Spain: 24,000 firms of 50–249 × €1,188 + 3,300 of 250–999 × €2,988 + 1,000 of 1,000+ × €7,188 + 3,000 agencies × €7,188 = €67M. EU = Spain × 10 by employment: 220.6M employed in the EU (Eurostat, Q3 2025) ÷ 22.39M in Spain (INE EPA, Q3 2025) = 9.9. World: employment screening services USD 7.19B in 2025, +7.3% a year to 2034 (Fortune Business Insights, page updated 23.11.2026). Serviceable (without 1,000+) €60M; target 5% = €3M. Firm counts are estimates.' },
    ],
  },
  {
    id: '08', title: 'NEXT',
    beats: [
      { name: 'three pilot employers, product running', ref: 'slide 6 · app sign-in page', auto: true, source: 'The flow scene of the app\'s sign-in page (src/app/login/Escena.tsx): three sample CVs checked in a loop.', note: 'It loops by itself. Make the ask while it runs. The team placeholders are gone.' },
    ],
  },
];

# Content audit

Source: `reference/pitch-source.html` (the 6-slide pitch from the app repo, `docs/pitch/index.html`).
Every text, figure and logo on stage is copied from it, except the three changes the speaker asked for on 13.12.2026 (below).

| Source slide | Scene · beats | Kept | Changed |
| --- | --- | --- | --- |
| 1 Title | 01 OPEN · 1.2, 1.3 | headline, subtitle, "Hackathon · 12.12.2026" | 1.1 is a new standby screen (the mark only) |
| 2 Problem | 02 PROBLEM · 2.1 to 2.4 | headline, Now, 11,000 figure, footnote, why the check waits (Then cut on 13.12) | 2.3 floods CVs while the figure counts up; 2.4 a CV copies the ad and the check slides to the final round; both play when reached going forward |
| 3 Solution | 04 SOLUTION · 4.1 to 4.6 | headline, In, three layers, Out, footnotes | layers arrive one per click |
| 4 Tech stack | 05 DEMO · 5.1, 5.2 | headline, both logo rows | none |
| 5 Business | 06 BUSINESS · 6.1 to 6.6 | headline, price ladder, first customers, market, footnote | the Network step turns black on its own beat |
| 6 Team + ask | 07 NEXT · 7.1, 7.2 | headline, four team slots | none |

## Changes asked for by the speaker (13.12.2026)
- **1.1 standby**: the name as a wordmark, with "Check" underlined and ticked in the verified colour, instead of the mark alone.
- **2.2 headline**: "Nobody checks them until the last round." became "Nobody checks if it's true until the last round." CVs are screened early; whether they are true is not checked until the end.
- **New scene 03 VOICES** (3.1 to 3.4): four quotes from the hackathon survey and one outside figure. Later scenes moved up by one (SOLUTION is 04, DEMO 05, BUSINESS 06, NEXT 07).

- **Scene 04 SOLUTION redrawn as the app's verification canvas** (2 beats instead of 6): CV read, Our records, then a blue frame "RefCheck agent · works on its own" around Verification and Referees, then Result. New headline: "Records first. Then the RefCheck agent. It searches and asks people on its own." Node texts come from the app (`src/components/fc/FlujoVerificacion.tsx`) and slide 3. The source headline is now the figure in the strip below (about 15 s to a first verdict, not 2 to 5 days per finalist, same two footnotes). The app shows claim counts on each connection; the slide shows words instead ("all", "unsettled", "still open") because no real run was chosen: TODO, put the counts of the demo candidate.

| On stage (translated) | Original (kit `json/respuestas.json`) | Who |
| --- | --- | --- |
| I asked AI to turn my medical CV into a corporate one. It made up things I have never done, like 'project leadership'. | R051 · p20_detalle: "Le pedí que me pasara el CV de médico a formato de empresa. Me inventó cosas que no he hecho nunca, tipo 'liderazgo de proyectos'." | Médico de familia, Madrid |
| It inflated my CV so much I was embarrassed to send it. | R025 · p20_detalle: "Para el CV, a ver si se notaba menos lo de no tener carrera. Me lo infló tanto que me daba vergüenza mandarlo." | QA automation engineer, Bilbao |
| Out of every ten cover letters I get, eight are from ChatGPT. | R157 · p21_detalle: "En las candidaturas, de cada diez cartas ocho son de ChatGPT, con el «Espero que este mensaje te encuentre bien» y todo." | Talent acquisition manager, Valencia |
| Posting the job: lots of CVs, little quality. | R022 · p13_que_has_probado: "Publicar ofertas: muchos CVs, poca calidad." | CTO, Madrid |

The quotes are shortened and translated, not reworded into new claims. "AI" in the first one stands for the tool the question (p20, use of AI) is about. The third is about cover letters, not CVs, and says so.

Outside figure (3.4): Resume Builder, survey of 2,000 U.S. residents who had applied for a job, Pollfish, January 2025: 24% lied on their resume; of those lies, years of experience 38%, skills and abilities 34%, lengths of positions held 32%. Read on resumebuilder.com/1-4-americans-have-lied-on-their-resume/ on 13.12.2026. It is a vendor survey of U.S. applicants, not Spanish data.

## Deliberately not carried over
- The Prev / Next / Full buttons: beatdeck has its own keys, overview (O) and presenter window (P).

## Decisions taken on the speaker's behalf
- Look: the app's own tokens (`themes/refcheck.css`) and the source deck's layout (`deck/deck.css`), not beatdeck's neutral theme. No default chrome; the RefCheck top bar is drawn in each scene.
- Type: the system face first, Inter bundled as fallback, as in the app.
- No closing "Questions?" screen and no QR: the source has neither.

## Open (TODO)
- Team names, roles and photos are placeholders in the source (`deck/deck.config.ts` → `team`).
- The title screen says 12.12.2026; the demos are on 13.12.2026.
- The hackathon rules ask for up to 5 slides; this deck now has 7 scenes (the source had 6 slides).

## Changes on 13.12: cost and price

- **New scene 06 COST** (not in the source), as a consulting exhibit: title with the number, one bar chart, takeaway on the right, sources bottom left. Only sources from 2025 on (asked on 13.12), so SHRM 2008 and CareerBuilder 2017 were dropped. No source from 2025 on gave the time per reference check or the cost of a bad hire that could be read at its origin, so both are our arithmetic and labelled "Team analysis".
- Outside figures: INE, Encuesta Trimestral de Coste Laboral Q2 2025 (€24.99 per hour worked, €3,256.54 per worker and month; read from a search result, the INE page would not load: TODO confirm). Checkr, "2026 HR Background Checks & Fraud Prevention Report", 1,000 senior HR leaders at organisations of 1,000+ staff: 53% chose "Cross-verification of candidate claims (like work history and credentials) against trusted records" as a gap in fraud coverage. Resume Builder, January 2025: 24%.
- Our arithmetic: company example from `docs/business-model.md` (450 staff, 70 hires) with 1.5 finalists per hire, each checked: 105 checks × 1 hour (assumption) × €24.99 = €2,624. RefCheck 105 × €9 = €945 (−64%), 105 × €3.90 = €410 (−84%). A hire that fails after three months: 3 × €3,256.54 = €9,770.
- **Price ladder lowered** from €39/€19/€8/€3.90 to €9/€7/€5/€3.90, because €39 was more than the manual check it replaces (€12–25). €3.90 kept: it is the floor in the business model (3× the estimated cost per scan). Proposal, not agreed with the team; `docs/business-model.md` in the app repo still says €39.
- **Market recomputed** at the €9 list price with the same volumes: TAM €8–16M Spain (1.82M and 0.87M scans × €9), about €80–160M EU; SOM about €0.1M ARR in year 3 (7,650 employer scans at a blended €6.30 plus 6,000 agency scans at €7.65). Was €35–71M and €0.4M.

- **Market rebuilt on a new volume assumption** (asked on 13.12: "€0.1M in year 3 is very little"). At €9 a CV the check is cheap enough for the whole shortlist, not only finalists, so volume goes from 0.6 checks per hire (business model) to 5 per hire. This 5 is our assumption, with no source. Hires implied by the business model: bottom-up 1.82M scans ÷ 0.6 = 3.03M; top-down 1.45M CV-driven indefinite contracts. TAM Spain = 1.45M to 3.03M hires × 5 × €9 = €65–136M; EU ×10 = €0.65–1.4B. Serviceable market (segments 1, 2 and agencies): employers 396k scans ÷ 0.6 × 5 = 3.3M checks, agencies 450k as before, 3.75M × €9 = €34M. Year-3 target €1.7M = 5% of that; the business model used 2% (would be €0.7M). The 5% is a target the team sets, not a forecast.

- **Pricing changed to subscription plans** (asked on 13.12), replacing the per-CV ladder and the market built on it. Proposal by Claude, not agreed figures: Starter €99/month for 15 CVs, Team €249 for 50, Scale €599 for 150; 30% off for employers that share staff records. Per-CV price = plan ÷ CVs included (€6.60, €4.98, €3.99). Justification on the slide: €25 by hand (1 h × €24.99, INE Q2 2025; the hour is our assumption) and our cost per check (€1.20 basic, €5.70 with agent and referees; estimates in `docs/business-model.md`, not measured).
- Cost slide follows: a firm checking 105 finalists a year fits Starter: €99 × 12 = €1,188 (−54% against €2,624); with 30% off €832 (−68%).
- Market: Spain = 24,000 × €1,188 + 3,300 × €2,988 + 1,000 × €7,188 + 3,000 agencies × €7,188 = €67.1M (firm counts are the business model's estimates). EU ×10. Serviceable without the 1,000+ segment: €59.9M. Year-3 target €3M = 5%, about 1,500 accounts; the business model's own plan of 300 employers and 40 agencies gives about €0.9M on these plans.

- **New scene 08 UNIT** (asked on 13.12: justify the subscription, what ElevenLabs costs, a kind of P&L). List prices: Claude Opus 5.5 $4 / $20 per million tokens (the model the app calls, `src/lib/claude.ts`); ElevenLabs Agents $0.08 a minute (2026 price guides; the per-minute rate excludes the LLM and telephony). Volumes are assumptions, the app logs no usage: 15k in / 5k out to read a CV; the agent on half the CVs at 150k in / 10k out; a 5-minute call on one CV in five; €0.10 for email, hosting and database. Web search fees and the voice call's LLM are not counted. USD taken 1:1. Result €0.74 per CV, 85% margin on Team; this replaces the €1.20 / €4.50 estimates of `docs/business-model.md`, which were also unmeasured.
- Order of the deck marked top right on every screen: 1 · Problem (02, 03), 2 · Solution (04, 05), 3 · Business case (06 cost, 07 plans, 08 unit P&L, 09 next).

- Scene 08 UNIT removed again (asked on 13.12): its P&L of one CV now sits in "Why this price" on scene 07, with the same figures and assumptions. The deck is back to 8 scenes.

- **Market shown as a funnel** (asked on 13.12: make the size bigger, the way consulting cases do it). Method: three lenses (top-down, bottom-up, cross-check), as in the Umbrex market sizing playbook. Top-down: employment screening services worldwide, USD 7.19B in 2025, CAGR 7.3% for 2026–2034 (Fortune Business Insights, page updated 23.11.2026; Mordor Intelligence gives USD 7.18B for the wider background screening market). That market includes criminal, credit and drug checks that RefCheck does not do: it is the spend category, not our addressable market. Bottom-up unchanged: Spain €67M. EU × 10 now has a source: 220.6M employed in the EU (Eurostat, Q3 2025) against 22.39M in Spain (INE EPA, Q3 2025), ratio 9.9. Not used: SEPE's 15.6M contracts signed in 2025, because turning contracts into checks needs a checks-per-hire figure we do not have.

- **Scene 08 NEXT redone** (asked on 13.12): the four team placeholders are replaced by the flow animation of the app's sign-in page (`src/app/login/Escena.tsx`), ported to `deck/scenes/Flow.tsx` with the same sample data, steps and timing, laid out in three columns for the stage. The witness panel says "the agent asks someone" where the app says "you are put in touch", to match scene 04. It loops while the beat is on screen; capture mode and reduced motion show one finished CV. The scene is now one beat (was two); the deck has 23.

- **Pay as you go added under the plans** (asked on 13.12): €9 a CV with no commitment, next to the three plans. Proposal by Claude, not an agreed figure; €9 was the list price of the earlier per-CV ladder. "A plan pays off from 11 CVs a month" = €99 ÷ €9.
- Pay as you go moved from a note to the first row of the plans table (asked on 13.12): four rows, pay as you go then Starter, Team and Scale.

- **Prices now follow one rule** (asked on 13.12: "everything must come out of calculations"). List price per CV = 40% of the hand cost: 0.40 × €24.99 = €10 (pay as you go; was €9, a round number). Plans = list price with a volume discount: Starter 15 × €10 × (1 − 1/3) = €100; Team 50 × €10 × 0.5 = €250; Scale 150 × €10 × 0.4 = €600; shown as €99, €249, €599. Plan sizes = staff of a typical firm in the tier (150, 600, 2,000) × 15.6% hires a year (the business model's example, 70 of 450) × 5 CVs per hire ÷ 12 = 10, 39, 130 CVs a month, rounded up to 15, 50, 150. Chosen parameters, not measured: one hour per check by hand, 5 CVs per hire, the 40% share, the three discounts.

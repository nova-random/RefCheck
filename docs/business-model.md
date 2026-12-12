# Fast check: business model, price set and product strategy

Hackathon version, 12-12-2026. Market: Spain first, then EU. Currency: EUR, excluding IVA.

**Model in one line:** the employer pays per CV scan, and the price falls from €39 to €3.90 as the company shares more of its employee records. Those records make every other customer's scans more accurate.

> [!NOTE]
> Estimates are marked *(est.)*. Only the figures with a source link are data. Check every *(est.)* figure before it goes in a pitch slide.

---

## 1. Price set

### Per-scan price by data tier

A scan = CV read + line-by-line verdict with evidence + list of people who can confirm each job.

| Tier | Who qualifies | Scan | Deep add-on | Discount on scan |
|---|---|---|---|---|
| **Open** | Shares nothing | **€39.00** | €29 | 0% |
| **Contributor** | Records for 25% or more of staff | **€19.00** | €22 | -51% |
| **Partner** | Records for 60% or more of staff | **€8.00** | €15 | -79% |
| **Network** | Records for 90% or more of staff, refreshed monthly | **€3.90** | €9 | -90% |

- **Deep add-on** = web-research agent plus the "Ask referees" outreach (email, chat or voice). It has real cost, so it is discounted less than the scan.
- **Coverage** = records shared ÷ headcount, counting former staff from the last 10 years (they are the people candidates will have worked with).
- **Option A** (employment records: company, role, start and end dates) counts 1.0. **Option C** (full HR export: A plus skills, performance, salary band) counts 1.5. A company that picks C reaches Partner at 40% coverage and Network at 60%.
- **Refresh rule:** the tier lapses one level for each quarter without a refresh. Stale records are worth little.
- **Sign-on credit:** the first upload at Contributor or above grants 10 free scans, once. It covers the legal and IT effort of the first export.

### Agencies and RPO (cannot share employee data)

| Scans per year | Price per scan |
|---|---|
| Up to 100 | €39 |
| 101 to 500 | €33 |
| Over 500 | €27 |

Agencies fund the model: they use the registry that employers build, and they pay for it at full price.

### Price anchors

| Vendor | Product | Price | Source |
|---|---|---|---|
| Checkr (US) | Reference verification | $10 | [Checkr](https://checkr.com/prices) |
| Checkr (US) | Employment verification | from $12.50 | [Checkr](https://checkr.com/prices) |
| Pescheck (NL) | Screening packages | €36, €64, €146 | [European Purpose](https://europeanpurpose.com/tool/pescheck) (secondary source) |
| Veremark | Packages per candidate | $42, $144, $183 | [European Purpose](https://europeanpurpose.com/tool/veremark) (secondary source) |
| Mitratech AssureHire | Per candidate search | $28.99 to $59.99 | [Mitratech](https://mitratech.com/fr/produits/assurehire/pricing/) |

**Why €39:** it sits between a single US check ($10 to $12.50) and a full EU screening package (€36 to €146). The scan covers more than a single check: every job line plus referees. It is the middle of the range, not the cheapest. No source gave a euro price for reference checks in Spain, so quote-check this with two buyers.

### Unit economics *(all est., measure with the real API key)*

| | Cost per scan |
|---|---|
| Base scan (CV read, registry check, report; Claude calls) | ~€1.20 |
| Deep add-on (agent session with web search, referee emails, voice minutes) | ~€4.50 |

- Margin at the lowest price: (€3.90 - €1.20) ÷ €3.90 = **69%**. The Network price is more than 3 times cost, which is the floor rule.
- Cost of data to us, for a 500-person company with 1,500 records and 40 scans a year: the discount is 40 × €35.10 = €1,404 a year, or about **€0.94 per record per year**.
- What the data buys: on the synthetic dataset, inflated job titles are caught for 190 of 190 network candidates and 0 of 190 external candidates ([README](../README.md#evaluación-sin-ia)). Registry coverage is what moves detection from 0% to near 100%. The data is synthetic and the test is circular, so quote it as an upper bound.

### Worked examples

| Company | Scans/yr | Open | Network | Saving |
|---|---|---|---|---|
| 100 staff, 18 hires a year | 11 | €429 | €43 | €386 |
| 450 staff, 70 hires a year | 40 | €1,560 | €156 | €1,404 |
| 3,000 staff, 360 hires a year | 216 | €8,424 | €842 | €7,582 |

The small company saves only about €390 a year. That is not enough to start a data-protection review. See hypothesis H2.

---

## 2. Market segments (Spain)

Segmented by job to be done and scan volume, not by industry.

| # | Segment | Firms *(est.)* | Scans/yr per firm *(est.)* | Can share data? | Fit |
|---|---|---|---|---|---|
| 1 | Mid-market, 50 to 249 staff | 24,000 | 11 | Yes, small HRIS | Medium |
| 2 | **Upper mid-market, 250 to 999 staff** | 3,300 | 40 | Yes, has an HRIS and an HR team | **High** |
| 3 | Enterprise, 1,000+ | 1,000 | 216 | Yes, but slow (legal, IT) and already has a screening vendor | Low for now |
| 4 | Recruitment agencies, headhunters, ETT | 3,000 | 150 | No (their data is candidates, not employees) | High on volume, needs coverage first |
| 5 | Small firms, 10 to 49 staff | 190,000 | 4 | No time, no HRIS | Out of scope |

**Job to be done (segments 1 to 3):** "When I am about to make an offer, I want to know the CV is true without calling five people, so I do not hire someone who invented a job."

**Job to be done (segment 4):** "When I put a candidate in front of a client, I want proof behind each line, so my placement does not collapse in the first month."

**Beachhead: segment 2.** Reasons:
- It has the data (HRIS, HR team that can export) and a volume of about 40 scans a year that makes the discount matter.
- Cold start: agencies pay well, but without registry coverage the product catches almost nothing for external candidates (0 of 190 inflated titles). Employers have to come first.
- Pick one sector and city (for example tech and services in Madrid and Barcelona) so that a candidate's last three employers are likely to be in the registry.

Spanish firm counts by size are estimates built on the INE total of 3.31 million active firms and 54.4% with no employees ([INE, 11-12-2025](https://ine.es/dyngs/Prensa/DIRCE2025.htm)). The size bands come from the INE table `DIRCE2025.xlsx`, which I could not open. Replace the estimates with it.

---

## 3. Market size

Unit: scans per year × €39 list price. Deep add-on revenue is not counted.

### Bottom-up (Spain)

| Segment | Scans/yr | List value |
|---|---|---|
| 1. 50 to 249 | 264,000 | €10.3M |
| 2. 250 to 999 | 132,000 | €5.2M |
| 3. 1,000+ | 216,000 | €8.4M |
| 4. Agencies | 450,000 | €17.6M |
| 5. 10 to 49 | 760,000 | €29.6M |
| **Total** | **1.82M** | **€71M** |

Scans per firm = headcount × annual hiring rate (12 to 18%) × 0.6 scans per hire (about 1.5 finalists on 40% of hires). *All est.*

### Top-down cross-check (Spain)

SEPE counted about 15.6 million contracts in 2025, a figure from one report that I could not confirm ([Moncloa, SEPE data](https://www.lamoncloa.gob.es/serviciosdeprensa/notasprensa/trabajo14/Documents/2026/dato-desempleo-diciembre-SEPE.pdf) gives monthly figures: 1,230,356 in December 2025, 37.29% indefinite). Assume 37% indefinite (5.8M), 25% of those are CV-driven roles (1.45M), 1.5 finalists, 40% scanned: about 0.87M scans, about **€34M**.

### Reconciliation

| Metric | Estimate | Scope |
|---|---|---|
| **TAM** | **€35M to €71M** a year in Spain; about **€0.35B to €0.7B** for the EU-27 (Spain is about 10% of EU employment, *est.*) | All employers with 10+ staff and agencies, at list price |
| **SAM** | **€33M** at list price, about **€23M** at realised prices | Segments 1, 2 and 4 (Spanish CVs, HR teams, agencies) |
| **SOM, year 3** | **about €0.4M ARR**, about 2% of realised SAM | 300 employer accounts and 40 agencies |

Realised SAM assumes that at maturity 60% of employer scans come from sharers at a blended €9, and agencies average 15% below list.

**SOM build:** 150 accounts in segment 2 (40 scans) plus 150 in segment 1 (11 scans) gives 7,650 scans. At a blended €21 (40% at €39, 60% at €9) that is €161k. 40 agencies × 150 scans × €33 average gives about €199k. The deep add-on on 25% of 13,650 scans at an average €22 gives about €75k. Total about **€435k**. Gross margin about 93% on the cost assumptions above.

| Metric | Now | Year 3 |
|---|---|---|
| TAM (Spain) | €35M to €71M | Grows with hiring volume and fraud awareness |
| SAM (realised) | €23M | About €23M, rises when EU languages are added |
| SOM | €0 | About €0.4M ARR |
| Registry size | 200 synthetic people | About 250,000 records *(est.: 83k staff plus about 2 former staff each)* |

**Honest reading:** at these prices Spain alone is a small revenue market. The value is the registry. Revenue scale needs the EU (10 times the market) or a second product on the registry (employment verification for banks and landlords, as Equifax's Work Number does in the US).

---

## 4. Product Strategy Canvas

### 1. Vision
Every CV line has a proof behind it, and the proof costs less than a phone call. Values: evidence over opinion, the employee's data is used only for verification, a lie is found by the record and not by a person's gut.

### 2. Market segments
Beachhead: 250 to 999 staff employers in one sector and city. Then agencies (segment 4), then 50 to 249 (segment 1). See section 2.

### 3. Relative costs
Not the cheapest at list price (€39 against $10 for a single US check). The cost position is **cheap for contributors, premium for takers**: a contributor pays about the price of one reference call per 10 scans. Competitors cannot match €3.90 because they have no registry to look up.

### 4. Value proposition

| | Contributor employer (segment 2) | Agency (segment 4) |
|---|---|---|
| **What before** | Reference calls by hand, 2 to 5 days per finalist; fake titles found after the hire | Placements fail on invented jobs; no time to check |
| **How** | Upload records once; scans become registry lookups plus an agent for the rest; referees chosen from real ex-colleagues | Same scan with the registry built by employers |
| **What after** | Verdict in about 15 seconds; a 90% lower bill; fewer inbound reference requests for their own staff | Proof per line to show the client |
| **Alternatives** | Manual reference calls, Checkr-style vendors, gut feel | Same, plus doing nothing |

### 5. Trade-offs (what we will not do)
- No sale of employee data to third parties. Records are used to answer verification requests only.
- No full HR export (option C) without a data-processing agreement and a staff notice.
- No criminal-record, credit or social-media checks. Employment and achievements only.
- No firms under 50 staff, no enterprise-first sales, no markets outside Spain until the registry has 50 firms in one sector.
- No free tier without data. Free scans only come from the sign-on credit.

### 6. Key metrics
- **North Star:** verified job lines per month where the answer came from a shared record (not from the agent). It grows when coverage grows and when scans grow.
- **OMTM this quarter:** number of employers that have uploaded records for 25% or more of staff.
- Support metrics: share of candidate employers found in the registry (coverage hit rate), scans per account, tier mix, refresh rate.

### 7. Growth
- **Product-led for the demo and the first 20 accounts, then founder-led sales** to segment 2. Account value at list price is too low for a sales team in segment 1 (about €430 a year).
- Channel: a recruiter signs up, scans a CV with the Open price, sees the "3 of 5 employers not in the registry" line, and is shown the Contributor offer in the same screen. The offer is the upsell.
- **Loop:** employer uploads → more employers found in the registry → better scans for everyone → more reason to upload. A second loop: each contributor's scans ask more employees to confirm → more records.
- Unit economics: see section 1. Cost of data about €1 per record per year.

### 8. Capabilities
- **Have:** CV reading, rules engine, registry check, agent with Nova, referee outreach (see [handoff](handoff-fact-check.md)).
- **Build:** HRIS export import (CSV first, then Personio, Factorial, Sage), coverage meter and tier billing, record audit (random sample against agent results), DPA templates in Spanish.
- **Partner:** a data-protection lawyer, a payments provider (Stripe), one HRIS vendor for a one-click export.

### 9. Can't and won't
- **Can't copy:** the registry only exists if employers contribute, and each contributor sees it get better. A new entrant starts at zero coverage.
- **Switching cost:** a Network-tier company loses 90% of its discount if it leaves, and its staff's verified history lives in the registry.
- **Won't copy:** screening vendors earn per check and would have to cut prices by 90% for sharers.
- **Weak spot:** a rival can offer the same deal. First-mover coverage in one sector is the only moat in the first year.

---

## 5. Hypotheses that must be true

| # | Hypothesis | Confidence | Cheapest test |
|---|---|---|---|
| H1 | Employers can lawfully share employment records for verification (legitimate interest or consent, with a DPA) and their staff accept it | **Low** | One hour with a Spanish data-protection lawyer; read AEPD guidance on employment verification |
| H2 | A saving of about €400 a year is enough to move a 100-person company; the sign-on credit and fewer inbound reference requests close the gap | **Low** | Ask 10 HR leads: "Would you export this file for these terms?" Count yeses |
| H3 | 60 firms in one sector and city give at least 25% of candidates a registry hit on their last employer | **Low** | Take the 200-person dataset, remove firms at random, measure hit rate by coverage |
| H4 | Agencies will pay €27 to €39 for a scan | **Medium** | Fake-door price page to 30 agencies; count clicks on "Buy 100 scans" |
| H5 | Costs per scan stay near €1.20 and €4.50 | **Medium** | Run 50 real CVs with the API key and log token and agent cost |
| H6 | Employers upload honest data (nobody uploads made-up records for a discount) | **Medium** | Audit rule: check 5% of records against agent findings; flag contradictions |
| H7 | Recruiters trust a verdict built on records they cannot see | **Medium** | Show 5 recruiters the evidence view; ask what they would still check by phone |

Run H1 and H2 first. If either fails, the incentive design falls and the model reverts to a plain per-scan price near €29.

---

## 6. Risks to the pitch

- **Data-for-discount looks like selling employee data.** Say "employment verification, same as the reference call the employer already answers," and keep records out of any resale.
- **The 90%-off line bounds revenue.** Judges may ask why a customer would ever pay €39. Answer: agencies, new entrants, and companies that have not yet signed the DPA.
- **The accuracy numbers are synthetic.** The 190 of 190 result comes from the same dataset the lies were built from. Present it as an upper bound.
- **Prices are anchored on US vendors and a secondary EU source.** Ask two Spanish buyers before presenting it as market price.

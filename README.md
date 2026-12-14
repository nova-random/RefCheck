# RefCheck

Check a CV against the professional network in seconds and know who to ask.

![A CV checked line by line: the RefCheck database, RefCheck agents asking official registers, and a call to a former colleague for the claim no record settles](docs/refcheck-flow.gif)

1. **Claude reads the CV** (PDF or text) and extracts what it claims: companies, roles, dates and years of experience (`src/lib/claude.ts`).
2. **A deterministic check cross-references it with Nova's data** (`src/lib/checks.ts`), with no AI, and every finding cites the row that backs it:
   - does the company exist in the registry?
   - if the candidate is in the network: do the role and dates match their history, and the years match what they declared?
   - the career path itself: overlaps, gaps, impossible dates and promotions that came too fast;
   - **who can confirm it**: people who worked at that company at the same time, and whether the candidate knows them directly or at two hops.
3. **Claude writes the report**: summary, risks, interview questions and a short message asking the closest referee for confirmation.

## Video

[Watch the promo video](docs/pitch/refcheck-video.mp4) (92 s): the problem, how jobs are added, the sources each CV line is checked against, the detail of one line, many CVs being checked at once, and Claude answering "How are the CV checks going?" with the RefCheck MCP.

## Getting started

```bash
npm install
cp .env.example .env.local   # and set your ANTHROPIC_API_KEY
npm run dev
```

With a key, reading the CV takes about 5-6 s (text or PDF) and the report about 8 s more; it loads after the check is shown. Both calls use Claude Opus 5.5 with `low` effort: with `medium` the report took 18 s with no improvement.

Without a key, the sample CVs work (they are generated from the dataset, with or without injected lies), but there is no PDF reading and no Claude report.

## Evaluation without AI

`npm run eval` generates, for the 192 people in the dataset with 2 or more jobs, their honest CV and another one with 4 lies (inflated role, dates stretched by 18 months, made-up company and 4 extra years), and runs the check on both. It measures the deterministic check on already-structured data, not Claude's reading of the CV.

| | Network candidate | External candidate |
|---|---|---|
| Honest CVs with a "Consistent" verdict | 192 of 192 | 192 of 192 |
| CVs with lies with a "High risk" verdict | 192 of 192 | 0 of 192 (16 "Review") |
| Inflated role detected | 190 of 190 | 0 of 190 |
| Stretched dates detected | 184 of 184 | 5 of 184 |
| Made-up company detected | 192 of 192 | 192 of 192 |
| Inflated years detected | 192 of 192 | 16 of 192 |

Takeaway: with network members the check is strong, but it is circular (the lies are measured against the same history they come from). With external candidates it only catches the made-up company: there, the value is the list of people who can confirm each job.

## Data

`data/` is the hackathon's synthetic dataset (Nova): 200 people, 788 jobs, 655 made-up companies and 415 relationships. There is no real personal data.

## License

Proprietary, all rights reserved. See [LICENSE](LICENSE).

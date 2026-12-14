# RefCheck

[![Live demo](https://img.shields.io/badge/demo-live-2ea44f)](https://random-rosy-five.vercel.app)
[![MCP server](https://img.shields.io/badge/MCP-server-6e56cf)](#use-it-from-your-ai-assistant)
[![Built with Claude](https://img.shields.io/badge/built%20with-Claude-d97757)](https://www.anthropic.com/claude)
[![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs)](https://nextjs.org)
[![License: proprietary](https://img.shields.io/badge/license-proprietary-lightgrey)](LICENSE)

Know which CV lines hold up, and who can confirm the rest.

**[Live demo](https://random-rosy-five.vercel.app)** · [Pitch video (92 s)](docs/pitch/refcheck-video.mp4)

![A CV checked line by line: the RefCheck database, RefCheck agents searching the web, and a call to a former colleague for the claim no record settles](docs/refcheck-flow.gif)

## The problem

Candidates now write their CVs with AI, and every CV matches the job ad word for word. Recruiters screen hundreds of them, and nobody checks whether what they say is true until the last round, when a reference call finally happens. By then the time is already spent.

RefCheck moves that check to the start: every applicant gets one before the first interview.

## How it works

Each line of the CV goes to the source that can settle it, cheapest first:

1. **Claude reads the CV** (PDF or text) and splits it into claims: jobs, titles, dates, degrees, certificates, languages (`src/lib/claude.ts`).
2. **The RefCheck database.** A deterministic check, with no AI, cross-references each claim with employer records and earlier checks. Every finding cites the row behind it (`src/lib/checks.ts`). It also checks the career path itself: overlaps, gaps, impossible dates and promotions that came too fast.
3. **RefCheck agents.** What the database can't settle goes to a Claude agent (one Managed Agents session per CV). It does OSINT on the open web (company sites, press, conference talks, GitHub, publications, public registries) and reads profiles in Nova Recruiter over MCP. It is read-only, and it answers with one verdict per claim, always with its sources (`src/lib/agente.ts`).
4. **A reference.** What no record settles, only someone who was there can. RefCheck finds people who worked with the candidate at the same company and time, a second agent looks them up in Nova Recruiter for their email, and RefCheck drafts a short question for the recruiter to approve, emails it through Resend, and can hold the conversation by voice with an ElevenLabs agent (`src/lib/correo.ts`, `src/lib/elevenlabs.ts`).
5. **The report.** Claude writes a summary, the risks and the questions to ask in the interview. It can be exported as a PDF.

## Use it from your AI assistant

RefCheck is also an MCP server, so recruiters can work from Claude, ChatGPT, Cursor or VS Code instead of the web app: "How are the CV checks going?", "Add this CV to the backend job", "Send me Rafael's report as a PDF".

```
https://random-rosy-five.vercel.app/api/mcp
```

- **OAuth**, for assistants that support it: the assistant registers itself, sends the recruiter to sign in and gets its token (OAuth 2.1 with PKCE and dynamic client registration).
- **A personal key** for everything else: create one in *Connect AI* in the app. It starts with `rc_`, is shown once, and goes in `Authorization: Bearer`.

Either way, requests run as that recruiter and only see their own company's jobs and candidates. Keys and connected assistants can be revoked from *Connect AI*.

| | Tools |
|---|---|
| See where hiring stands | `get_overview`, `list_candidates`, `get_candidate`, `get_job_status`, `get_report_pdf` |
| Add jobs | `list_jobs`, `create_job` (from a posting's text or link), `import_jobs` (from an ATS or InfoJobs) |
| Check CVs | `add_candidate` (add a CV to a job and verify it), `check_cv` (verify once, without saving) |

The full reference, with a `curl` session, is at [/docs](https://random-rosy-five.vercel.app/docs).

## Technical decisions

- **The verdict is not the model's opinion.** Claude reads and writes; the database check is deterministic, and every finding points to the row or the source that backs it. Nothing is reported as a lie: the report says what the records show and who could confirm it.
- **Cheapest source first.** A database lookup costs milliseconds, an agent costs a minute and tokens, a person costs their goodwill. Each claim only moves on when the step before couldn't settle it.
- **Latency was measured, not guessed.** Reading a CV takes about 5–6 s and the report about 8 s more, and the report loads after the check is already on screen. Both use Claude Opus 5.5 with `low` effort: with `medium` the report took 18 s and wasn't better.
- **The agents never send anything.** Each one gets only the Nova tools it needs: the verification agent can search and read profiles; the contacts agent can also reveal a referee's email. Sending is left to the app, after the recruiter approves the message.

## Evaluation

`npm run eval` takes the 192 people in the dataset with 2 or more jobs and generates two CVs for each: an honest one and one with 4 lies (an inflated title, dates stretched by 18 months, a made-up company and 4 extra years). It runs the deterministic check on both. It measures the check on already-structured data, not Claude's reading of the CV.

| | Network candidate | External candidate |
|---|---|---|
| Honest CVs with a "Consistent" verdict | 192 of 192 | 192 of 192 |
| CVs with lies with a "High risk" verdict | 192 of 192 | 0 of 192 (16 "Review") |
| Inflated title detected | 190 of 190 | 0 of 190 |
| Stretched dates detected | 184 of 184 | 5 of 184 |
| Made-up company detected | 192 of 192 | 192 of 192 |
| Inflated years detected | 192 of 192 | 16 of 192 |

**What it means:** with network members the check is strong, but it is circular, since the lies are measured against the same history they come from. With external candidates the database only catches the made-up company. That gap is why the agents and the reference step exist.

## Stack

Next.js (App Router) on Vercel · Supabase · Resend · Claude API and Managed Agents · MCP · ElevenLabs Agents · Apify for job boards.

ATS imports (Greenhouse, Lever, Ashby, Personio, Workable, SmartRecruiters, Recruitee, InfoJobs) use connectors that follow each platform's documented API, with simulated responses filled from the dataset (`src/lib/ats/`).

## Getting started

```bash
npm install
cp .env.example .env.local
npm run dev
```

| Variable | What it turns on |
|---|---|
| `ANTHROPIC_API_KEY` | Reading PDFs and the report. Without it, the sample CVs still work. |
| `NOVA_VAULT_ID`, `AGENTE_ID`, `AGENTE_CONTACTOS_ID`, `AGENTE_ENV_ID` | The real agents with access to Nova Recruiter's MCP (see below). Without them, the agents' run is simulated, marked as such, and settles nothing. |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Accounts, and each company's jobs and candidates, with row-level security. Without it, data goes to Upstash Redis or local files. |
| `ELEVENLABS_API_KEY`, `ELEVENLABS_AGENT_ID` | The reference conversation by voice. Without them it falls back to text. |
| `RESEND_API_KEY` | Emailing references. Without it, messages stay in the outbox, and they only really go out to allowed addresses. |
| `APIFY_API_KEY` | Importing postings from job boards. |

To set up the agents, once and with the same Anthropic key as the deployment:

```bash
npm run nova-oauth     # sign in to Nova Recruiter's MCP; the token goes to a Managed Agents vault (NOVA_VAULT_ID)
npm run agente-setup   # creates the verification and contacts agents and their environment, and prints their ids
```

`npm test` runs the unit tests; `npm run eval` runs the evaluation above.

## Context

Built over a weekend in December 2026 at the **Claude Community × Nova Hackathon — Reinventing Networking**.

`data/` is the event's synthetic dataset from Nova: 200 people, 788 jobs, 655 made-up companies and 415 relationships. There is no real personal data.

## License

Proprietary, all rights reserved. See [LICENSE](LICENSE).

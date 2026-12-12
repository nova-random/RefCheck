# RefCheck · Design direction

The visual style for the RefCheck frontend. Every screen is built from this file and checked against it. The tokens live in `src/app/globals.css` and the shared pieces in `src/components/ui.tsx`: change a look there, not screen by screen.

Rewritten on 2026-12-12. It replaces the earlier "evidence report" direction (warm paper, IBM Plex, petrol accent, square markers, footnotes), which read as generated and was dropped the same day.

## 1. What the style has to do

RefCheck tells a recruiter, in seconds, whether a CV holds up against employer records, the web and people who worked with the candidate. The style has two jobs:

1. **Say the answer first.** Every screen opens with a sentence that states the situation, before any table or chart.
2. **Look like a finished product in a live demo.** It is shown on a projector to a jury, so it must read from across a room.

Brand words: clear, calm, fact-based, fast.

**Design read:** a product-page language (Apple and Factorial as references, Obsidian for restraint): a pale grey canvas, white rounded panels, large semibold headlines, black pill buttons, blue links.

### Goals
- The situation of a job or a candidate is readable in under 3 seconds, from the headline alone.
- Detail is one press away, never all on screen at once.
- One look across all screens.

### Non-goals
- A marketing landing page. This file covers the app and its sign-in page.
- Dark mode (see §9).

### Anti-goals (fails even if it "works")
- It looks like any AI SaaS: gradients, glow, sparkle icons, badge-everything, grids of stat cards.
- Small uppercase labels with wide tracking, monospaced decoration, hairline boxes around everything.
- Colour used for decoration, so red, amber and green stop meaning a verdict.
- Any number, name or claim shown without a real source in the data.

## 2. How we got here

| Direction | What it was | Why it was dropped |
|---|---|---|
| Evidence report | Warm paper, IBM Plex, ruled lines, footnotes, square markers | Dense and recognisably generated |
| Dashboard (Stripe-like) | Side menu, stat tiles, tables | Too much on first view |
| Technical dark (Palantir, Celonis) | Dark canvas, mono labels, hairline grids | The team prefers white; still read as generated |
| **Product page (chosen)** | Grey canvas, white panels, sentence headlines, pills | Calm, legible from far away, hides detail until asked |

## 3. Identity

Three things make a screen recognisably RefCheck.

1. **The headline is a sentence.** It ends with a period, and a second sentence in `--muted` (or in the state colour) completes it: "3 candidates need a look. 14 are clear to interview." or "Rafael C. 4 claims don't hold up."
2. **States are said in words.** A small round dot in the state colour, then the word in that colour. No tinted badges, no filled chips.
3. **White panels on grey, with no outline.** Structure comes from the panel and from space, not from borders. Hairlines appear only between rows inside a panel.

## 4. Colour

Light theme only. State colours are reserved meanings, not palette.

### Core
| Token | Hex | Use |
|---|---|---|
| `--paper` | `#F5F5F7` | Page background |
| `--surface` | `#FFFFFF` | Panels, top bar, tables, inputs |
| `--side` | `#EDEDF0` | Track of segmented controls, hover fills, quiet wells |
| `--ink` | `#1D1D1F` | Text, headlines, the primary button |
| `--muted` | `#6E6E73` | Secondary text, the second sentence of a headline |
| `--rule` | `#E6E6EA` | Hairlines between rows inside a panel |
| `--control-border` | `#D2D2D7` | Outline of inputs and secondary buttons |

### Accent
| Token | Hex | Use |
|---|---|---|
| `--accent` | `#0066CC` | Links and the focus ring. Never a button fill |
| `--accent-hover` | `#004C99` | Link hover |
| `--accent-tint` | `#E6F0FB` | The selected line of the annotated CV, a selected row |

Black is the action colour (primary button); blue only means "this goes somewhere".

### States (meanings, never decoration)
| Token | Hex | Tint | Means |
|---|---|---|---|
| `--risk` | `#C4291C` | `#FDECEA` | High risk, False, errors |
| `--review` | `#9A5B00` | `#FFF3D6` | Needs review, Doubtful, warnings |
| `--ok` | `#1A7F37` | `#E4F5E8` | Clear, Verified |
| `--none` | `#6E6E73` | `#EDEDF0` | Not checked, Not verified |

Tints are for alert boxes and for the chosen option of the decision control, not for chips.

## 5. Typography

The system face first (`-apple-system`, SF Pro on Apple devices), with **Geist** as the fallback everywhere else, loaded with `next/font/google`. Numbers use the same face with tabular figures; a real monospace (Geist Mono, `.font-code`) is only for code and keys.

| Role | Size / line height | Weight | Tracking |
|---|---|---|---|
| Page headline (h1, `tTitulo`) | 40 / 1.08 (30 on mobile) | 600 | -0.022em |
| Section heading (`tSeccion`) | 24 (22 inside the report) | 600 | -0.015em |
| Panel heading | 17 to 19 | 600 | -0.01em |
| Row title | 15 | 600 | 0 |
| Body | 14 to 15 / 1.5 | 400 | 0 |
| Meta | 13, `--muted` | 400 | 0 |
| Label (`etiquetaSeccion`) | 13 | 600 | 0 |

Rules:
- Sentence case everywhere. No uppercase labels, no wide tracking.
- Semibold (600) is the heaviest weight. No bold (700).
- Numbers use tabular figures (`num`), never a monospaced face.

## 6. Space, shape, depth

- **Page:** max width 1360px, padding 32 desktop and 16 mobile, 40 above the headline.
- **Radius:** 18px panels (`rounded-panel`), 10px inputs and small boxes (`rounded-control`), full pill for buttons, tabs, chips and segmented controls.
- **No borders on panels, no shadows in the page.** Secondary buttons get a 1px ring (`shadow-btn`). Only things that float over the page (drawer, menus) carry `shadow-pop`. The CV sheet in the report has a soft shadow so it reads as a sheet of paper.
- **Hairlines** (`--rule`) only between rows inside a panel.

## 7. Components

All in `src/components/ui.tsx` unless said otherwise.

**Top bar** (`Sidebar.tsx`). There is no side menu. A sticky bar holds the logo (a black rounded square with a white tick, then "RefCheck" and the company), the menu (Home with a red count, Jobs, Candidates), a search pill, "Connect AI", the "+ Add job" pill and the account. On mobile the menu opens as a drawer.

**Breadcrumb** (`Miga`). Blue links separated by `›`, the current page in `--muted`.

**Buttons.** Primary (`btn1`): black pill, white text. Secondary (`btn2`): white pill with a 1px ring. One primary per region. Labels say the action and its object.

**Links** (`enlace`). Blue, underline on hover. A link that leads to a list ends with `›` ("1 high risk ›").

**Tabs** (`Pestanas`). A segmented pill control on a `--side` track; the active tab is black with white text. It scrolls sideways on narrow screens instead of wrapping.

**Filters** (`FiltroChip`). A pill that reads "+ Location"; once set, "Location Madrid ×".

**State** (`Estado`). Round dot plus the word in the state colour.

**Verdict bar** (`BarraVeredictos`). A thin stacked bar with the share of each verdict among a job's applicants.

**Tables** (`tabla`, `th`, `td`, `filaTabla`). Inside a white panel, no outer border, hairlines between rows, none after the last. The whole row is the target.

**Drawer** (`Cajon`). A panel that slides in from the right over a light scrim, closed with ×, Escape or a press outside. Used for an applicant on the job page and for a claim in the report.

**Decision control** (`DecisionControl.tsx`). Interview / Hold / Pass as a segmented pill; the chosen one takes its state colour.

**Inputs** (`campo`). White, 1px `--control-border`, 10px radius, visible label above.

**Alert box.** State tint background, state-coloured text, 10px radius. Says what happened and what to do.

**Focus.** 2px `--accent` outline on every interactive element. Never removed.

## 8. Screens

**Home.** Headline with what needs a look, a line of blue count links, the "Waiting on you." table, then "Your jobs." as white cards with a verdict bar each.

**Jobs and Candidates.** Headline, then one table in a panel. Candidates adds status tabs, a search pill and filter chips.

**Job page** (`PositionView.tsx`). Breadcrumb, title and actions, tabs, filters, the applicants table. A row opens the drawer with the next step, what does not add up, what the job asks for, the background, the decision and a link to the full report.

**Full report** (`candidate-profile/CandidateProfile.tsx`). Read like a CV:
- The header says the verdict as a sentence, then one line with what was verified and where the references stand, with the decision on the right.
- The centre is **the CV as a sheet**, as the candidate wrote it, with every checked claim underlined in its state colour (solid for verified, wavy for false, dashed for not verified). A switch shows all checks, only the issues, or the original CV.
- Pressing a claim opens the **drawer** with what the CV says, what we found, how it was checked, the sources and the question to ask.
- A sticky column on the right lists "What needs a look" (each row opens the same drawer) and the interview guide.
- Under the CV, "Beyond the CV" holds the rest as **collapsed sections** (`Seccion`), each with a dot for its worst finding and its conclusion in one line: job match, career timeline, embellishment, referees. "Expand all" opens them together.
- Nothing is left out; less is shown at first. The exported PDF is always the complete report.

**Sign-in** (`src/app/login`). From 1024px the page is split: the form on the left third on the grey canvas, and on the right a white block with the headline, two sentences and the flow scene. No header bar and no footer strip: the logo floats top left, and the logos of the tools RefCheck works with drift in one line under the scene.

**Add jobs** (`import/page.tsx`). Three ways in as tabs, then a review step. This screen came from another branch and still uses heavier type and underlined tabs; bring it to this file when it is next touched.

**Referee pages** (`witness/[token]`, `fc/WitnessVoice.tsx`). Built as a dark call screen before this direction and not reviewed since.

## 9. Theme

Light only. Recruiters use it in office daylight and the demo is on a projector, where dark screens wash out. No theme toggle is shipped.

## 10. States

Every screen with data has all three, each naming the cause and the next action:
- **Loading:** says what is happening, where the result will appear.
- **Empty:** says why and offers the one action.
- **Error:** alert box with what failed and what to try.

## 11. Motion

In the app: hover, press and focus transitions of 120ms, the drawer sliding in, a chevron turning when a section opens. No fade-ups, no pulsing, no shimmer. Respect `prefers-reduced-motion`.

### Sign-in page (the exception)

- **Flow scene** (`Escena.tsx`). Inside an inset well (28px radius, `--paper` with an inner shadow) a job posting holds its applications; one CV at a time flies out and opens as a white card, each line is read, the icon of how it is settled appears, then its status; a line no record settles goes to a referee, who answers by call or chat; the verdict is written back in the queue. One tick is 170ms and the flight 480ms, so a CV takes about 4 seconds. It pauses while the tab is hidden or focus is in the form. With reduced motion one finished CV is shown and nothing moves.
- **Logo line.** The logos drift left in a 45s loop with faded edges (`.fc-cinta`), in grey until hovered, and pause on hover.

## 12. Responsive

Below 768px: the top bar collapses to logo and menu button; page padding 16; headline 30; the report's right column goes under the CV; tables scroll sideways inside their panel; tabs scroll instead of wrapping. Tap targets at least 36px high.

## 13. Copy

UI language is English. Plain, factual, short.
- Headlines are sentences with a period. Section headings can be questions the section answers ("Does the CV meet the job?").
- Say what the data says, with numbers when they are real.
- No em dashes, no buzzwords, no emoji.
- The product is written **RefCheck**, one word.

## 14. Tokens for Tailwind v4

These are in `src/app/globals.css`. Use the utilities (`bg-paper`, `bg-surface`, `text-muted`, `border-rule`, `text-accent`, `text-risk`…) and never raw Tailwind colours or hex values in components. `npm run check:style` fails on them.

```css
@theme {
  --color-paper: #F5F5F7;
  --color-surface: #FFFFFF;
  --color-side: #EDEDF0;
  --color-ink: #1D1D1F;
  --color-muted: #6E6E73;
  --color-rule: #E6E6EA;
  --color-control-border: #D2D2D7;
  --color-accent: #0066CC;
  --color-accent-hover: #004C99;
  --color-accent-tint: #E6F0FB;
  --color-risk: #C4291C;
  --color-risk-tint: #FDECEA;
  --color-review: #9A5B00;
  --color-review-tint: #FFF3D6;
  --color-ok: #1A7F37;
  --color-ok-tint: #E4F5E8;
  --color-none: #6E6E73;
  --color-none-tint: #EDEDF0;

  --font-sans: -apple-system, BlinkMacSystemFont, "SF Pro Text", var(--font-ui), system-ui, sans-serif;
  --font-mono: -apple-system, BlinkMacSystemFont, "SF Pro Text", var(--font-ui), system-ui, sans-serif;
  --font-code: var(--font-ui-mono), ui-monospace, monospace;

  --radius-control: 10px;
  --radius-panel: 18px;

  --shadow-btn: 0 0 0 1px var(--color-control-border);
  --shadow-pop: 0 24px 60px -16px rgb(0 0 0 / 0.28), 0 0 0 1px rgb(0 0 0 / 0.06);
}
```

The PDF report (`src/lib/informe-pdf.ts`) and the referee e-mail (`src/lib/correo-html.ts`) carry their own copy of the colours and still use the earlier palette.

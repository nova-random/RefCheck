# Fast check · Design direction

The visual style for the Fast check frontend. Every screen is built from this file and checked against it. It is applied together with the antislop rules (`~/.claude/skills/antislop`), which act as a filter: this file gives direction, antislop rejects slop.

Agreed on 2026-12-12. Reference mockup: `.superpowers/brainstorm/646-1797087612/content/merged.html` (local only, not committed).

## 1. What the style has to do

Fast check tells a recruiter, in seconds, whether a CV holds up against the Nova network, and who can confirm each stage. The style has two jobs:

1. **Make a verdict trustworthy at a glance.** Every finding is traceable to a record, and the design shows that.
2. **Look like a real product in a live demo.** It is shown on a projector to a jury, so it must read from across a room.

Brand words: serious, fact-based, trust, fast, modern.

**Design read:** a recruiter-facing verification tool, in an evidence-report language (calm like Mercury, confident sizes like Wise), dial **ENERGY 2 / RHYTHM 1 / MOTION 1**.

- ENERGY 2: calm surfaces, but big, heavy headlines and one confident accent.
- RHYTHM 1: screens are working tools; consistent structure is deliberate, so the recruiter always finds the verdict, the findings and the sources in the same place.
- MOTION 1: hover and focus states only. Speed is shown by the result arriving, not by animation.

The sign-in page is the one exception: MOTION 3, because it is the front door of the live demo and shows what the product does before anyone signs in. See §11.

### Goals
- A verdict, its score and its reason are readable in under 3 seconds.
- Every claim on screen points to the record behind it.
- One look across all screens: no screen keeps the old zinc/indigo/sky styling.

### Non-goals
- A marketing landing page. This file covers the app.
- Dark mode (see §9).
- A logo. The product name is set in type until a logo is designed (§8).

### Anti-goals (fails even if it "works")
- It looks like any AI SaaS: gradients, glow, sparkle icons, pill-everything, soft floating cards.
- Colour used for decoration, so red/amber/green stop meaning a verdict.
- It looks like a spreadsheet: dense, flat, no hierarchy.
- Any number, name or claim shown without a real source.

## 2. Approaches considered

| Direction | What it was | Why not alone |
|---|---|---|
| A · Calm (Mercury) | Serif verdict, muted colours, soft cards | Reads elegant more than fast; serif + beige is becoming its own trend |
| B · Bold (Wise) | Heavy type, verdict in a big tinted block, pill buttons | Readable from far away, but leans consumer-friendly rather than serious |
| C · Evidence | Paper, ruled lines, monospaced dates, footnotes to sources | Strongest fit for "fact-based"; risk of feeling dense |

**Chosen: C with B's type scale.** C carries the product's real promise (every finding has a source) into the look. B's sizes fix C's density and make the verdict land in a live demo.

## 3. Identity motif

Two things make a screen recognisably Fast check. Use them consistently and nowhere else.

1. **Footnotes to records.** A finding ends with a marker like `[1]` in the accent colour, and the sources are listed under the findings: `[1] historial_laboral · R114 · etapa 2`. Never show a contradiction without its footnote.
2. **Square state markers.** A small filled square (radius 1px) in the state colour sits before every verdict and stage status. Squares, not dots: it marks an entry in a record, not a traffic light.

A third, supporting gesture: a **2px ink rule** under the verdict header, like the top rule of a report. Used once per screen, under the screen's main fact.

## 4. Colour

Light theme only. Max 3 core colours + 1 accent (R-29); state colours are reserved meanings, not palette.

### Core
| Token | Hex | Use |
|---|---|---|
| `--paper` | `#FAF9F6` | Page background. Warm off-white, like report paper |
| `--surface` | `#FFFFFF` | Nav bar, tables, panels that hold actions |
| `--ink` | `#111316` | Text, headings, the 2px report rule, table header rule |
| `--muted` | `#5D6168` | Secondary text, labels, dates. 5.9:1 on paper, 6.2:1 on white |
| `--rule` | `#E4E2DC` | Hairlines between rows and around panels (not text) |
| `--control-border` | `#8A8D93` | Borders of inputs and secondary buttons. 3.3:1 on white (WCAG 1.4.11) |

### Accent (one, used sparingly)
| Token | Hex | Use |
|---|---|---|
| `--accent` | `#0F4C5C` | Deep petrol. Primary button, links, footnote markers, focus ring. 9.0:1 on paper |
| `--accent-hover` | `#0B3A47` | Primary button hover |
| `--accent-tint` | `#E6EFF1` | Selected row or active filter background only |

The accent never appears on icons, borders, decorative lines or backgrounds of large areas.

### States (meanings, never decoration)
| Token | Hex | Tint (for alerts only) | Means |
|---|---|---|---|
| `--risk` | `#B42318` | `#FBEAE8` | Alto riesgo, Contradicha, errors |
| `--review` | `#B54708` | `#FDF1E4` | Revisar, warnings |
| `--ok` | `#1E7A46` | `#E8F3EC` | Consistente, Confirmada |
| `--none` | `#5D6168` | `#F3F2EE` | Sin comprobar, No verificable |

All state text passes AA on paper, white and its own tint (lowest: `--ok` on its tint, 4.7:1). States are shown as **square marker + coloured text**, not as filled pills. Tints are used only for an alert or error message box, never for chips.

## 5. Typography

**IBM Plex Sans** for words, **IBM Plex Mono** only where values must line up. Reason: Plex was drawn for technical documentation; its mono is a true sibling, so records, dates and sources feel part of the same voice instead of a "terminal" costume. Load both with `next/font/google` (`IBM_Plex_Sans` weights 400/500/600/700, `IBM_Plex_Mono` 400/500), replacing Geist.

### Scale (sizes from direction B)
| Role | Size / line height | Weight | Tracking |
|---|---|---|---|
| Verdict | 44 / 1.0 (34 on mobile) | 700 | -0.03em |
| Score | 56 / 0.9, Mono (40 on mobile) | 500 | -0.04em; the `/100` at 18 in `--muted` |
| Page title (h1) | 32 / 1.1 | 700 | -0.025em |
| Section heading (h2) | 18 / 1.3 | 700 | -0.01em |
| Row title | 16 / 1.35 | 600 | -0.005em |
| Body | 14 / 1.5 | 400 | 0 |
| Meta / labels / table headers | 13 / 1.45, `--muted` | 400 (headers 600) | 0 |
| Fact numbers | 24, Mono | 500 | 0 |
| Dates, ids, counts | 13, Mono, tabular | 400 | 0 |
| Footnote markers / sources | 11 / 12, Mono | 500 / 400 | 0 |

Rules:
- Sentence case everywhere. No uppercase labels with wide tracking (R-06).
- Mono is never used for headings or prose.
- Dates in records use `MM.YYYY` (`07.2021–01.2024`); full dates `DD.MM.YYYY`.
- Numbers use tabular figures (`font-variant-numeric: tabular-nums`).

## 6. Space, shape, depth

- **Spacing scale** (px): 4, 8, 12, 16, 20, 24, 28, 32, 48. Rows 14px vertical padding; sections 24 to 28 apart; page padding 28 desktop, 16 mobile. Content max width 1152px.
- **Radius:** 4px for inputs and secondary buttons; 8px for panels and tables; 1px for state squares; **pill (999px) only on the primary button**, so the one pill on a screen means "the action". Nothing else is pill-shaped (R-11).
- **Borders over shadows.** Panels use a 1px `--rule` border. No shadows in the app (R-12), except a 1px subtle shadow on menus/popovers that float over content.
- **Rules carry structure:** 1px `--rule` between rows, 1px `--ink` under table headers, 2px `--ink` under the screen's main fact.

## 7. Components

**Navigation bar.** White, 60px high, 1px rule below. Product name in Plex Sans 700 17px. Tabs are links; the current one is `--ink`, 600, with a 2px ink underline (shape + weight, not colour only). Right side: user name and role in meta. Every tab goes to a page that exists (R-24).

**Breadcrumb.** Meta size; parent links in `--accent` 500; separator `/`.

**Verdict header** (check result, candidate profile). Left: meta line (name · how the CV was read · time taken in mono), then the verdict at 44px in its state colour with a square marker. Right: score in mono. Below: the 2px ink rule. Then a fact row: 2 to 4 counts (mono 24 + meta label), separated from findings by a hairline. Only real counts from the check.

**Findings list (trajectory).** Grid: dates column (mono, 120px) · role (row title) + company (meta) · status (square + text, right). A contradiction adds one sentence under the role in body size, ending with its footnote marker. Sources list follows the list, in mono 12.

**Status.** Square marker (9px) + 13px 600 text in state colour. Labels from the app: Confirmada, Hay quien lo confirme, No verificable, Contradicha; verdicts Consistente, Revisar, Alto riesgo; Sin comprobar.

*Proposed (Claude's call, open to change):* "Hay quien lo confirme" is not a verdict colour: show it in `--ink` with a hollow square (1.5px `--ink` outline), meaning "pending, someone can settle it".

**Priority** (position queue). Same marker system, mapped to states: Validar primero = `--risk`, Validar = `--review`, Listo = `--ok`, Comprobar = `--none`. *(Claude's call.)*

**Claude's report** (summary, risks, interview questions, message to the referee). Prose section under the findings: h2 per part, body text at 14/1.6 with a max line length of about 70 characters. Interview questions as a numbered list. The draft message sits in a white panel (8px radius, 1px rule) with a secondary "Copiar mensaje" button. Label the section as written by Claude in meta text, so the recruiter can tell generated text from checked data. *(Claude's call.)*

**Tables** (candidates queue). White, 8px radius, 1px rule border. Header 13px 600 `--muted`, sentence case, 1px ink rule below. Columns come from the decision the recruiter makes: who, verdict, what to validate, who can confirm. First column: name (row title) + meta line. Whole row opens the candidate; the name is the link.

**Buttons.**
- Primary: `--accent` background, white 15px 600, pill, min height 44px, hover `--accent-hover`. One per screen region.
- Secondary: white, `--ink` 14px 600, 1px `--control-border`, radius 4px, min height 44px, hover `#F3F2EE`.
- Disabled: 40% opacity, `cursor: not-allowed`.
- Labels say the action and its object: "Pedir confirmación a Lucía", "Añadir candidatos", "Importar del ATS". No arrows by default (R-08).

**Links.** `--accent`, 500; underline on hover.

**Inputs.** White, 1px `--control-border`, radius 4px, 15px text, min height 44px, visible label above in 13px 600. Placeholder only as a hint, never as the label.

**Confirmation panel** ("who can confirm"). White panel, 8px radius: person's name + what they can confirm (row title), how they are connected and when they overlapped (meta, years in mono), primary button on the right. Initials only, no generated avatars (R-23).

**Alert / error box.** State tint background, state-coloured text, square marker, radius 4px. Says what happened and what to do.

**Focus.** 2px `--accent` outline, 2px offset, on every interactive element. Never removed.

**Sign-in layout** (`src/app/login/page.tsx`). From 1024px the page is split: sign-in on the left third, and what Fast check is on the right two thirds, a white pane with a 1px rule on its left: the h1, two sentences, then the flow scene. Below 1024px the sign-in comes first. The footer lists, standing still, what Fast check runs on (Claude, ElevenLabs, Supabase, Nova, Next.js) and where postings and CVs come from, as logo plus name, then the consent line.

**Flow scene** (sign-in page only, `src/app/login/Escena.tsx`). The job posting card sits in the middle (megaphone icon, title, place) with its applications queued under it as PDF files. One CV at a time leaves the queue, flies out to the right, and opens as a page with a 1px `--ink` border: name, role, the 2px ink rule, then its lines. Each line is read (it gets `--accent-tint`, the selected-row colour), the icon of how it is settled appears (code, web, Nova network, voice call) with that method in meta text, then its status. A line no record settles is marked "Needs a witness", and a card under the page connects you with someone who worked with the candidate (name, how they know them, years in mono); they answer by voice call (shown as a quote with the call length) or by chat (your question and their reply as two messages), and the line takes their answer as its status, with the call or chat icon. The verdict shows at the top of the page and is written back next to the file in the queue. Then the next CV goes out. Labelled "Sample run · fictional position and candidates".

## 8. Not decided yet (left open on purpose)

- **Logo.** Until designed, the product name in Plex Sans 700 is the mark. Do not invent an icon.
- **Icons.** The app still needs none: square markers and text carry state. The sign-in flow scene uses a small set drawn for it (`src/app/login/iconos.tsx`): 24px grid, 1.5px stroke in the current colour, square caps and mitred corners, so they match the square markers and ruled lines instead of a library's rounded look. Always next to text that says the same thing. Reuse these before adding any other set.
- **Marketing pages.** Out of scope; would need their own rhythm (likely RHYTHM 2).

## 9. Theme

Light only. Reason: the report-on-paper metaphor is the identity, recruiters use it in office daylight, and the demo is on a projector where dark UIs wash out. No theme toggle is shipped, so nothing half-works (R-21, R-34).

## 10. States

Every screen with data has all three, each naming the cause and the next action (R-27):
- **Loading:** says what is happening, in the same place the result will appear ("Leyendo el CV…", then "Contrastando con la red…"). The report from Claude loads after the check and shows its own loading line.
- **Empty:** says why and offers the one action ("Sin candidatos todavía. Añade CV o importa desde tu ATS." + the button).
- **Error:** alert box with what failed and what to try.

## 11. Motion

Hover, press and focus transitions only, 120ms ease-out, colour and background only. No fade-ups, no pulsing, no skeleton shimmer loops. Respect `prefers-reduced-motion`.

### Sign-in page (the exception, MOTION 3)

The sign-in page runs the flow scene (§7) as a loop, because it is what the jury sees first and it shows the product's promise: a posting brings in CVs, each CV is opened and each line is checked by code against a record or by an agent on the web or the network, and a person settles what no record can.

- **What moves:** the flying file (position, a slight tilt), the page opening (opacity and a small scale), the reading highlight, and status text and colour (300ms ease-out). No glow, blur, bounce or typing effects.
- **One CV, about 7 s, or 9 s with a witness:** it leaves the queue and flies right (900 ms), the page opens (300 ms), its four lines are read, checked and settled one after another (900 ms each); if a line needs a witness, the witness card appears, the call or message goes out, the answer arrives and settles the line (about 2 s); the verdict holds, the page closes and the next CV goes out. Three candidates in turn: one by phone, one with no witness, one by chat.
- **No pause button**, by the owner's decision on 2026-12-12, although it runs past 5 s (WCAG 2.2.2). It stops on its own while the tab is hidden and while focus is in the sign-in form.
- **Reduced motion:** one finished CV is shown open, with its verdict in the queue, and nothing moves.
- Everything else on the page follows the app's MOTION 1 rules.

## 12. Responsive

Below 700px: page padding 16; verdict 34, score 40; fact row becomes 2 columns; findings rows stack the dates above the role; tables become stacked cards (one candidate per block, header labels hidden). Tap targets at least 44px. No horizontal scroll.

## 13. Copy

UI language is English (the app was built in English for the jury; this replaced the earlier Spanish decision on 2026-12-12). Plain, factual, short.
- Say what the data says, with numbers when they are real: "Registrado como «Data Scientist», hasta 06.2022: 19 meses menos."
- No em dashes (R-02), no buzzwords ("inteligente", "potente", "revolucionario"), no emoji.
- Never show a figure, name or claim without a source in the data.

## 14. Tokens for Tailwind v4

Put these in `src/app/globals.css` and use the utilities (`bg-paper`, `text-muted`, `border-rule`, `bg-accent`, `text-risk`…) instead of raw Tailwind colours (`zinc-*`, `stone-*`, `indigo-*`, `sky-*`, `blue-*` are retired).

```css
@theme {
  --color-paper: #FAF9F6;
  --color-surface: #FFFFFF;
  --color-ink: #111316;
  --color-muted: #5D6168;
  --color-rule: #E4E2DC;
  --color-control-border: #8A8D93;
  --color-accent: #0F4C5C;
  --color-accent-hover: #0B3A47;
  --color-accent-tint: #E6EFF1;
  --color-risk: #B42318;
  --color-risk-tint: #FBEAE8;
  --color-review: #B54708;
  --color-review-tint: #FDF1E4;
  --color-ok: #1E7A46;
  --color-ok-tint: #E8F3EC;
  --color-none: #5D6168;
  --color-none-tint: #F3F2EE;

  --font-sans: var(--font-plex-sans), system-ui, sans-serif;
  --font-mono: var(--font-plex-mono), ui-monospace, monospace;

  --radius-control: 4px;
  --radius-panel: 8px;
}
```

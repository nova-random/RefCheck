# Apply the Fast check design system · Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move every screen of the app from the scaffold styling (zinc/stone/indigo/sky, Geist) onto the agreed style in `DESIGN.md`.

**Architecture:** Tokens live once in `src/app/globals.css` (`@theme`) and are consumed as Tailwind utilities (`bg-paper`, `text-risk`…). Shared pieces in `src/components/ui.tsx` carry the type scale, buttons and the square state marker, so screens compose them instead of repeating classes. A small guard script fails on any retired colour class, so "no screen keeps the old styling" is checkable, and a pure helper numbers the evidence footnotes.

**Tech Stack:** Next.js 16.5 (App Router), React 19, Tailwind CSS 4.3, TypeScript, `next/font/google`, Node's built-in test runner via `tsx --test`.

**Spec:** `DESIGN.md` (repo root). Read it before any task; section numbers below (§) refer to it. Antislop rules (`~/.claude/skills/antislop`, mode: during) apply as a filter.

## Global Constraints

- Before writing Next.js code, read the relevant guide in `node_modules/next/dist/docs/` (AGENTS.md); fonts: `app/getting-started/fonts.md`.
- Work on a branch `style/design-system`, not on `main`.
- Colours only from the §14 tokens. Retired: `zinc-*`, `stone-*`, `slate-*`, `gray-*`, `neutral-*`, `red-*`, `amber-*`, `emerald-*`, `green-*`, `blue-*`, `indigo-*`, `sky-*` and arbitrary hex like `bg-[#F7F7F5]`.
- Fonts: IBM Plex Sans (400/500/600/700) and IBM Plex Mono (400/500). Geist is removed.
- Mono only for dates, scores, ids, counts, sources (§5). Sentence case; no `uppercase` + wide tracking labels.
- Dates in records `MM.YYYY`, ranges with an en dash: `07.2021–01.2024`; current stage `hoy`.
- Red/amber/green/grey mean states only (§4). The accent `#0F4C5C` only on primary buttons, links, footnote markers, focus ring, `accent-tint` selection.
- Pill radius only on the primary button; 4px controls; 8px panels; no shadows except floating menus (§6).
- Light theme only; no dark-mode classes (§9).
- Interactive elements: min height 44px, `cursor: pointer`, 2px accent focus outline with 2px offset, hover state (§7).
- Motion: colour/background transitions 120ms only; spinners `motion-safe:animate-spin` (§11).
- UI copy stays Spanish; no em dashes, no emoji, no buzzwords (§13). Do not change wording except where a step says so.
- Below 700px follow §12 (stacking, sizes, no horizontal scroll).
- Don't change data, API routes or `src/lib` behaviour; this is a styling change plus the footnote helper.

## Review Focus

1. **Long text on a phone:** long company names, "Hay quien lo confirme", long candidate names at 375px wrap inside their column; nothing scrolls sideways. (Visual check in Tasks 4, 5, 9.)
2. **Finding with no evidence:** a hallazgo with `evidencia: []` gets no marker, and the sources list is not rendered when no finding has evidence. (Unit test in Task 4.)
3. **Two findings citing the same row:** they share one footnote number; the sources list doesn't repeat it. (Unit test in Task 4.)
4. **Clean check:** a CV with 0 alerts, 0 warnings and 0 referees shows honest zeros, a green Consistente verdict, and no empty "who can confirm" panel. (Visual check in Task 4, using a demo CV without injected lies.)
5. **Keyboard on the candidates table:** Tab reaches each candidate's name link with a visible petrol focus ring on paper and white; Enter opens the candidate. (Check in Task 5.)

---

### Task 1: Style guard

**Files:**
- Create: `scripts/check-style.ts`
- Create: `scripts/check-style.test.ts`
- Modify: `package.json` (scripts)

**Interfaces:**
- Produces: `findViolations(source: string): { line: number; match: string }[]` exported from `scripts/check-style.ts`; CLI `npm run check:style -- [paths...]` (default `src`), exits 1 and prints `path:line  match` per violation, exits 0 with `style ok` when clean. `npm run test:unit` runs every `*.test.ts` under `scripts/` and `src/`.

- [ ] **Step 1: Create the branch**

Run: `git switch -c style/design-system`, then commit the spec and this plan on it so the branch carries its own direction:
`git add DESIGN.md AGENTS.md .gitignore docs/superpowers/plans/2026-12-12-apply-design-system.md && git commit -m "Design direction and plan for applying it"`

- [ ] **Step 2: Write the failing tests** in `scripts/check-style.test.ts` with `node:test` + `node:assert/strict`:
  - `flags retired palette utilities`: `findViolations('<p className="text-zinc-500 bg-blue-50">')` returns two entries, matches `text-zinc-500` and `bg-blue-50`, both `line: 1`.
  - `flags arbitrary hex colours`: `'bg-[#F7F7F5]'` → one violation.
  - `flags wide-tracked uppercase`: `'uppercase tracking-wide'` → one violation.
  - `allows design tokens`: `'bg-paper text-risk border-rule bg-accent text-muted'` → `[]`.
  - `reports line numbers`: `'ok\ntext-red-700'` → `[{ line: 2, match: 'text-red-700' }]`.

- [ ] **Step 3: Add scripts and run the tests to see them fail**

In `package.json` add `"check:style": "tsx scripts/check-style.ts"` and `"test:unit": "tsx --test \"scripts/**/*.test.ts\" \"src/**/*.test.ts\""`.
Run: `npm run test:unit`. Expected: FAIL, module or export `findViolations` not found.

- [ ] **Step 4: Implement `findViolations` and the CLI** in `scripts/check-style.ts`

Three regexes, applied per line: palette `\b(?:bg|text|border|ring|outline|divide|decoration|placeholder|from|via|to|fill|stroke|shadow)-(?:zinc|stone|slate|gray|neutral|red|amber|emerald|green|blue|indigo|sky|violet|purple|yellow|orange|rose|teal|cyan)-\d{2,3}(?:\/\d+)?\b`; hex `\[#[0-9a-fA-F]{3,8}\]`; tracked caps `\buppercase\b[^"'`]*\btracking-(?:wide|wider|widest)\b`. CLI walks the given paths for `.ts`, `.tsx`, `.css` files (skip `*.test.ts`). Run only when executed directly (compare `import.meta.url` with `process.argv[1]`), so the test can import it.

- [ ] **Step 5: Run the tests to see them pass**

Run: `npm run test:unit`. Expected: 5 passing.
Run: `npm run check:style`. Expected: exit 1, listing violations in about 16 files (this is the baseline the next tasks clear).

- [ ] **Step 6: Commit**

```bash
git add scripts/check-style.ts scripts/check-style.test.ts package.json
git commit -m "Style guard: fail on retired colour classes"
```

### Task 2: Tokens, fonts and app shell

**Files:**
- Modify: `src/app/globals.css`
- Modify: `src/app/layout.tsx`
- Modify: `src/components/Header.tsx`

**Interfaces:**
- Produces: Tailwind utilities from the §14 `@theme` block (`bg-paper`, `bg-surface`, `text-ink`, `text-muted`, `border-rule`, `border-control-border`, `bg-accent`, `hover:bg-accent-hover`, `bg-accent-tint`, `text-risk`/`bg-risk`/`bg-risk-tint`, same for `review`, `ok`, `none`; `font-sans`, `font-mono`; `rounded-control` (4px), `rounded-panel` (8px)). CSS variables `--font-plex-sans`, `--font-plex-mono` set on `<html>`.

- [ ] **Step 1: Run the guard on these files to see them fail**

Run: `npm run check:style -- src/app/globals.css src/app/layout.tsx src/components/Header.tsx`. Expected: exit 1 (`bg-[#F7F7F5]`, `zinc`, `stone`, `blue`).

- [ ] **Step 2: Replace `globals.css`** with `@import "tailwindcss";`, the §14 `@theme` block verbatim, and a base layer: `body` on `paper`/`ink`/`font-sans`, `font-variant-numeric: tabular-nums` on `.font-mono`, `button:not(:disabled), [role="button"], a[href], summary, label[for] { cursor: pointer }`, `:disabled { cursor: not-allowed }`, a `:focus-visible` rule of `2px solid var(--color-accent)` with `outline-offset: 2px`, and `@media (prefers-reduced-motion: reduce)` setting transitions/animations to `none`. Remove the old `:root` and `@theme inline` blocks.

- [ ] **Step 3: Swap fonts in `layout.tsx`.** `IBM_Plex_Sans({ variable: "--font-plex-sans", subsets: ["latin"], weight: ["400","500","600","700"] })` and `IBM_Plex_Mono({ variable: "--font-plex-mono", subsets: ["latin"], weight: ["400","500"] })`; remove Geist. Body: `flex min-h-full flex-col bg-paper text-ink`.

- [ ] **Step 4: Restyle the nav (§7 Navigation bar)** in `layout.tsx` and `Header.tsx`: white bar, 60px min height, `border-b border-rule`; "Fast check" Plex Sans 700 17px, `tracking-tight`; drop the round "PR" avatar and keep "Pablo R." + "Talent acquisition · Derporis" as text (13px, `text-muted` for the role). Tabs in `Pestanas`: `text-muted` by default; active `text-ink font-semibold` with a 2px `border-ink` underline flush with the bar's bottom edge, plus `aria-current="page"`; 44px min tap height; hover `text-ink`.

- [ ] **Step 5: Verify**

Run: `npm run check:style -- src/app/globals.css src/app/layout.tsx src/components/Header.tsx`. Expected: `style ok`.
Run: `npm run lint`. Expected: no errors.
Start the dev server with preview_start `{ name: "fast-check" }`, open `/`, and check: paper background, Plex fonts loaded (`document.fonts.check('16px "IBM Plex Sans"')` is true), active tab underlined, Tab key shows the petrol focus ring on each tab.

- [ ] **Step 6: Commit**

```bash
git add src/app/globals.css src/app/layout.tsx src/components/Header.tsx
git commit -m "Design tokens, IBM Plex and the restyled nav bar"
```

### Task 3: Shared pieces in `ui.tsx`

**Files:**
- Modify: `src/components/ui.tsx`
- Modify (tone key rename only): `src/components/CandidateProfile.tsx`, `src/app/import/page.tsx`, `src/components/PositionView.tsx`, and any other file `npx tsc --noEmit` reports after the rename

**Interfaces:**
- Consumes: Task 2 utilities.
- Produces (all exported from `@/components/ui`):
  - Class strings (same names as today, new values): `btn1` (primary: `bg-accent` white 15px 600, `rounded-full`, min-h-11, px-5, `hover:bg-accent-hover`, disabled 40%), `btn2` (secondary: `bg-surface text-ink` 14px 600, `border border-control-border rounded-control`, min-h-11, px-4, `hover:bg-none-tint`), `enlace` (`text-accent font-medium hover:underline`, min-h-11), `tarjeta` (`rounded-panel border border-rule bg-surface`), `campo` (`rounded-control border border-control-border bg-surface` 15px, min-h-11, placeholder `text-muted`), `etiquetaSeccion` (13px 600 `text-muted`, sentence case, no tracking).
  - New type-scale strings: `tVeredicto` (`text-[44px] max-[699px]:text-[34px] font-bold tracking-[-0.03em] leading-none`), `tTitulo` (`text-[32px] font-bold tracking-[-0.025em] leading-tight`), `tSeccion` (`text-lg font-bold tracking-[-0.01em]`), `tFila` (`text-base font-semibold`), `tMeta` (`text-[13px] text-muted`), `num` (`font-mono tabular-nums`).
  - `type Tono = "riesgo" | "revisar" | "ok" | "ninguno" | "pendiente"` (replaces `rojo | ambar | verde | gris | azul`).
  - `Estado({ tono, children }: { tono: Tono; children: ReactNode })`: 9px square marker (`rounded-[1px]`, filled in the state colour; for `pendiente` a 1.5px `border-ink` hollow square) + 13px 600 text in the state colour (`pendiente` → `text-ink`). Marker `aria-hidden`.
  - `Chip` is kept as an alias of `Estado` (same props, `punto` prop removed) so callers compile unchanged.
  - `Etiqueta({ fuerte, children }: { fuerte?: boolean; children: ReactNode })`: plain label for non-state tags; `fuerte` → `text-ink font-semibold`, otherwise `text-muted`. 13px, no background.
  - `ChipVeredicto`, `ChipPrioridad`, `TONO_VEREDICTO` keep their signatures, mapped: Consistente→`ok`, Revisar→`revisar`, Alto riesgo→`riesgo`, null→`ninguno` "Sin comprobar"; priority alta→`riesgo`, media→`revisar`, baja→`ok`, sin_comprobar→`ninguno`.
  - `Aviso` uses `bg-risk-tint text-risk` / `bg-review-tint text-review`, `rounded-control`, square marker before the text.
  - `Miga`: 13px `text-muted`, links `text-accent font-medium`.
  - `Cargando`: unchanged API; 14px `text-muted`.
  - `Spinner`: `motion-safe:animate-spin`, border colours `border-rule border-t-ink`.

- [ ] **Step 1: Run the guard to see it fail**

Run: `npm run check:style -- src/components/ui.tsx`. Expected: exit 1.

- [ ] **Step 2: Rewrite `ui.tsx`** to the interface above. Replace the file's header comment with one line pointing to `DESIGN.md`.

- [ ] **Step 3: Rename tone keys at call sites.** Mapping: `rojo`→`riesgo`, `ambar`→`revisar`, `verde`→`ok`, `gris`→`ninguno`. The two `tono="azul"` "Imprescindible" chips (`import/page.tsx`, `PositionView.tsx`) become `<Etiqueta fuerte>Imprescindible</Etiqueta>` and their "Valorable" partners `<Etiqueta>Valorable</Etiqueta>`: criticality is a label, not a verification state (§4).

- [ ] **Step 4: Verify**

Run: `npx tsc --noEmit`. Expected: no errors.
Run: `npm run check:style -- src/components/ui.tsx`. Expected: `style ok`.
Run: `npm run lint`. Expected: no errors.

- [ ] **Step 5: Commit**

```bash
git add src/components/ui.tsx src/components/CandidateProfile.tsx src/app/import/page.tsx src/components/PositionView.tsx
git commit -m "Shared UI pieces: type scale, buttons and square state markers"
```

### Task 4: CV check result with evidence footnotes

**Files:**
- Create: `src/lib/footnotes.ts`
- Create: `src/lib/footnotes.test.ts`
- Modify: `src/components/CheckResult.tsx`
- Modify: `src/app/check/page.tsx`

**Interfaces:**
- Consumes: Task 3 exports; `Hallazgo` from `@/lib/types` (`evidencia: string[]`, `etapa: number | null`).
- Produces: `numerarFuentes(hallazgos: Hallazgo[]): { fuentes: string[]; notas: (h: Hallazgo) => number[] }` in `src/lib/footnotes.ts`. `fuentes` holds each distinct evidence string once, in first-appearance order; `notas(h)` returns the 1-based numbers of `h.evidencia`.

- [ ] **Step 1: Write the failing tests** in `src/lib/footnotes.test.ts` (`node:test`), with a local `h(evidencia: string[])` factory building a minimal `Hallazgo`:
  - `numbers sources in order of appearance`: findings `[h(["historial R114#2"]), h(["registro E031"])]` → `fuentes` `["historial R114#2", "registro E031"]`; `notas` of the second → `[2]`.
  - `reuses the number for a repeated row`: `[h(["historial R114#2"]), h(["historial R114#2", "registro E031"])]` → `fuentes.length === 2`; `notas` of the second → `[1, 2]`.
  - `finding without evidence has no notes`: `[h([])]` → `fuentes` `[]`, `notas` → `[]`.

- [ ] **Step 2: Run them to see them fail**

Run: `npm run test:unit`. Expected: FAIL, cannot find `./footnotes`.

- [ ] **Step 3: Implement `numerarFuentes`** in `src/lib/footnotes.ts` (single pass building the list and an index map).

- [ ] **Step 4: Run them to see them pass**

Run: `npm run test:unit`. Expected: all passing (Task 1's 5 + these 3).

- [ ] **Step 5: Restyle `Resultado` in `CheckResult.tsx`** to the §7 verdict header, findings list and status rules, keeping its props and data flow:
  - Header: meta line (name · "CV leído por Claude" or "CV de ejemplo leído sin IA" · `{segundos} s` in `num`), verdict in `tVeredicto` + state colour with a square marker sized `0.3em`; score right in Plex Mono 500 56px (40px below 700px) with `/100` at 18px `text-muted`; then a `border-b-2 border-ink`.
  - Fact row: alertas, avisos, etapas declaradas, personas pueden confirmar, as `num` 24px over a `tMeta` label; 4 columns, 2 below 700px; hairline below. Real counts only, zeros shown as `0`.
  - Stages: grid `120px 1fr auto` (dates stacked above role below 700px). Dates `num` 13px `text-muted` formatted `MM.YYYY–MM.YYYY` or `MM.YYYY–hoy`; role `tFila`; company `tMeta`. Status via `Estado`: confirmada→`ok`, corroborable ("Hay quien lo confirme")→`pendiente`, no_verificable→`ninguno`, contradicha→`riesgo`. Non-ok findings for the stage go underneath at 14px, each followed by its footnote markers `<sup>` (`num` 11px 500 `text-accent`, `[n]`).
  - Sources list after the stages and general findings: `num` 12px `text-muted`, `[n]` in `text-accent`; omit it when `fuentes` is empty.
  - Referees ("who can confirm") as the §7 confirmation panel, one per referee; vía label from the existing `VIA` map; omit the section when there are none.
  - Injected-lies block and Claude's report: §7 "Claude's report" rules; label the report "Redactado por Claude" in `tMeta`; draft message in a `tarjeta` with a `btn2` "Copiar mensaje" (only if the component already offers copying; otherwise no button).
  - Remove `ESTADO`/`NIVEL`/`VEREDICTO` colour maps that become unused.

- [ ] **Step 6: Restyle `check/page.tsx`** (the "Comprobar un CV" form): page title `tTitulo`, fields with `campo` and visible labels, demo-CV picker as `btn2`s, submit as `btn1`, loading line "Leyendo el CV…" / "Contrastando con la red…" where the result will appear (copy from the file if it exists; otherwise these exact strings), errors through `Aviso`.

- [ ] **Step 7: Verify**

Run: `npm run check:style -- src/components/CheckResult.tsx src/app/check/page.tsx src/lib/footnotes.ts`. Expected: `style ok`.
Run: `npm run lint && npx tsc --noEmit`. Expected: clean.
In the preview, `/check`: run a demo CV with injected lies and one without. Expected: risky one shows red verdict, contradicted stage with `[n]` markers matching the sources list; clean one shows Consistente, honest zeros, no empty panels (Review Focus 4). Resize to 375×812: no horizontal scroll (`document.documentElement.scrollWidth <= innerWidth`), dates above roles (Review Focus 1). Screenshot both widths.

- [ ] **Step 8: Commit**

```bash
git add src/lib/footnotes.ts src/lib/footnotes.test.ts src/components/CheckResult.tsx src/app/check/page.tsx
git commit -m "Check result in the evidence style, with numbered sources"
```

### Task 5: Positions list and position view

**Files:**
- Modify: `src/app/page.tsx`
- Modify: `src/components/PositionView.tsx`

**Interfaces:**
- Consumes: Task 3 exports.

- [ ] **Step 1: Run the guard to see it fail**

Run: `npm run check:style -- src/app/page.tsx src/components/PositionView.tsx`. Expected: exit 1.

- [ ] **Step 2: Restyle the positions list (`page.tsx`)**: page title `tTitulo`, each position a `tarjeta` row with its title as `tFila` link, meta line with counts in `num`, its most urgent validation as an `Estado`; primary action `btn1`, secondary `btn2`; empty state per §10 ("Sin posiciones todavía…" keeps the file's existing copy if present) with its one action.

- [ ] **Step 3: Restyle `PositionView.tsx`** following the reference mockup's Screen 2: breadcrumb, `tTitulo` + meta line (dates in `num`, `DD.MM.YYYY`), actions top right (`btn2` then `btn1`); section "Qué validar primero" (`tSeccion`) with `tMeta` "ordenado por riesgo"; table per §7 Tables: header row 13px 600 `text-muted` sentence case with `border-b border-ink`, rows `border-rule`, candidate name `tFila` as the row's link with the meta line under it, verdict/priority via `ChipVeredicto`/`ChipPrioridad`, references in `num`. Below 700px rows stack as blocks with header hidden (§12). Requirements list uses `Etiqueta` for Imprescindible/Valorable (done in Task 3) and `campo` for the notes box.

- [ ] **Step 4: Verify**

Run: `npm run check:style -- src/app/page.tsx src/components/PositionView.tsx`. Expected: `style ok`.
Run: `npm run lint && npx tsc --noEmit`. Expected: clean.
In the preview: `/` and one position. Keyboard: Tab through the table, each candidate name shows the petrol focus ring and Enter opens the candidate (Review Focus 5). 375px: no horizontal scroll, rows stacked. Screenshot both widths.

- [ ] **Step 5: Commit**

```bash
git add src/app/page.tsx src/components/PositionView.tsx
git commit -m "Positions list and position view in the new style"
```

### Task 6: Candidate page within a position

**Files:**
- Modify: `src/components/CandidateProfile.tsx`

**Interfaces:**
- Consumes: Task 3 exports; `Resultado` from Task 4 (unchanged props).

- [ ] **Step 1: Run the guard to see it fail**

Run: `npm run check:style -- src/components/CandidateProfile.tsx`. Expected: exit 1.

- [ ] **Step 2: Restyle** the requirement list ("what the position needs validated") as ruled rows (`border-rule`) with requirement text `tFila`-sized 15px and status via `Estado` (`ESTADO_REQ` already mapped in Task 3), then `Resultado`. Section headings `tSeccion`, actions `btn1`/`btn2`, errors `Aviso`.

- [ ] **Step 3: Verify**

Run: `npm run check:style -- src/components/CandidateProfile.tsx && npm run lint`. Expected: clean.
Preview `/positions/<id>/candidates/<cid>` (open it from Task 5's table) at 1280 and 375. Screenshot.

- [ ] **Step 4: Commit**

```bash
git add src/components/CandidateProfile.tsx
git commit -m "Candidate page within a position in the new style"
```

### Task 7: Adding candidates and importing positions

**Files:**
- Modify: `src/components/AddCandidates.tsx`, `src/components/add/parts.tsx`, `src/components/add/variants.tsx`, `src/components/add/VariantSwitcher.tsx`, `src/components/FromAts.tsx`, `src/app/import/page.tsx`

**Interfaces:**
- Consumes: Task 3 exports.

- [ ] **Step 1: Run the guard to see it fail**

Run: `npm run check:style -- src/components/AddCandidates.tsx src/components/add src/components/FromAts.tsx src/app/import/page.tsx`. Expected: exit 1.

- [ ] **Step 2: Restyle the three add-candidate variants and their parts**: drop zones as `tarjeta` with a 1px dashed `border-control-border` (dashed signals "drop here"), file rows ruled, platform choices as `btn2`, primary `btn1`, live queue (variant C) using `ChipPrioridad`. Keep the variant structure; this restyles, it doesn't pick a variant. The dev-only `VariantSwitcher` bar: `bg-ink text-surface`, buttons with visible focus.

- [ ] **Step 3: Restyle `FromAts.tsx` and `import/page.tsx`**: page title `tTitulo`, platform list as ruled rows with the platform name `tFila` and example domain in `num` `text-muted`, inputs `campo` with labels, `Spinner` inside busy buttons, errors `Aviso`.

- [ ] **Step 4: Verify**

Run the Step 1 guard command. Expected: `style ok`.
Run: `npm run lint && npx tsc --noEmit`. Expected: clean.
Preview `/positions/<id>/add?variant=` for each of the three variants, and `/import`, at 1280 and 375. Screenshot each.

- [ ] **Step 5: Commit**

```bash
git add src/components/AddCandidates.tsx src/components/add src/components/FromAts.tsx src/app/import/page.tsx
git commit -m "Add-candidates and import screens in the new style"
```

### Task 8: Teammate's verified-CV profile page

This page (`/candidate-profile`, merged from PR #1) is a teammate's design in progress. **Before starting, confirm with the user that restyling it now is wanted**; if not, skip this task and exclude `src/app/candidate-profile` in Task 9's guard run.

**Files:**
- Modify: `src/app/candidate-profile/data.ts` (the `STATUS` class map only)
- Modify: `src/app/candidate-profile/CandidateProfile.tsx`

**Interfaces:**
- Consumes: Task 3 exports.

- [ ] **Step 1: Run the guard to see it fail**

Run: `npm run check:style -- src/app/candidate-profile`. Expected: exit 1.

- [ ] **Step 2: Remap `STATUS`** to tokens: verified→`ok`, partial→`review`, unverified→`none`, false→`risk` (`text-*`, `bg-*-tint`, `ring-*`, `decoration-*`, `bar` `bg-*`). Keep the highlight styles that carry meaning (wavy = likely false, dashed = unverified) since they are not colour-only signals. Replace the `icon` glyphs' use with the square marker where they act as status badges; keep the field for the timeline if used there.

- [ ] **Step 3: Restyle `CandidateProfile.tsx`** to the type scale and components (verdict header, ruled rows, `btn1`/`btn2`, panels `tarjeta`, sticky timeline on `bg-surface` with `border-rule`, drawer with the one allowed floating shadow).

- [ ] **Step 4: Verify**

Run: `npm run check:style -- src/app/candidate-profile && npm run lint`. Expected: clean.
Preview `/candidate-profile` at 1280 and 375; open the interview-guide drawer and close it with Escape. Screenshot.

- [ ] **Step 5: Commit**

```bash
git add src/app/candidate-profile
git commit -m "Verified-CV profile page in the new style"
```

### Task 9: Whole-app gate

**Files:** none new (fixes go in the files they belong to).

- [ ] **Step 1: Guard, types, lint, tests, build**

Run: `npm run check:style && npx tsc --noEmit && npm run lint && npm run test:unit && npm run build`. Expected: `style ok`, no errors, all tests pass, build succeeds.

- [ ] **Step 2: Click-through at 1280×800 and 375×812** with the preview on every route: `/`, `/check`, `/import`, `/positions/<id>`, `/positions/<id>/add` (3 variants), `/positions/<id>/candidates/<cid>`, `/candidate-profile` (if Task 8 ran). For each: no console errors (`read_console_messages`), no horizontal scroll, every button and link does its action, Tab order follows the visual order with a visible focus ring.

- [ ] **Step 3: Antislop Delivery Gate**

Run the full gate from the antislop skill (four blocks) against the app and write the PASS/FAIL report, with evidence per line, into the final message. Any FAIL is fixed before handing over.

- [ ] **Step 4: Commit any fixes**

```bash
git add -A src
git commit -m "Design system: whole-app pass fixes"
```

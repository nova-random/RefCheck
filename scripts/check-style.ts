// Fails on styling that DESIGN.md retired: raw Tailwind palette colours, hex colours outside the tokens and
// wide-tracked uppercase labels. Usage: npm run check:style -- [paths...]  (default: src)
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const RULES = [
  /\b(?:bg|text|border|ring|outline|divide|decoration|placeholder|from|via|to|fill|stroke|shadow|accent|caret)-(?:zinc|stone|slate|gray|neutral|red|amber|emerald|green|blue|indigo|sky|violet|purple|yellow|orange|rose|teal|cyan)-\d{2,3}(?:\/\d+)?\b/g,
  /\[#[0-9a-fA-F]{3,8}\]/g,
  /\b(?:stroke|fill|color)="#[0-9a-fA-F]{3,8}"/g,
  /(?<!=)["'`]#[0-9a-fA-F]{3,8}["'`]/g,
  /\buppercase\b[^"'`]*\btracking-(?:wide|wider|widest)\b/g,
];

export function findViolations(source: string): { line: number; match: string }[] {
  const found: { line: number; match: string; col: number }[] = [];
  source.split("\n").forEach((text, i) => {
    for (const rule of RULES) {
      for (const m of text.matchAll(rule)) found.push({ line: i + 1, match: m[0], col: m.index ?? 0 });
    }
  });
  return found.sort((a, b) => a.line - b.line || a.col - b.col).map(({ line, match }) => ({ line, match }));
}

function files(p: string): string[] {
  if (statSync(p).isDirectory()) return readdirSync(p).flatMap((f) => files(path.join(p, f)));
  return /\.(tsx?|css)$/.test(p) && !p.endsWith(".test.ts") ? [p] : [];
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const targets = process.argv.slice(2);
  let count = 0;
  for (const file of (targets.length ? targets : ["src"]).flatMap(files)) {
    for (const v of findViolations(readFileSync(file, "utf8"))) {
      console.log(`${file}:${v.line}  ${v.match}`);
      count++;
    }
  }
  if (count) {
    console.log(`\n${count} retired style(s). See DESIGN.md §14.`);
    process.exit(1);
  }
  console.log("style ok");
}

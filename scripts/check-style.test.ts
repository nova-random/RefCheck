import { test } from "node:test";
import assert from "node:assert/strict";
import { findViolations } from "./check-style";

test("flags retired palette utilities", () => {
  const v = findViolations('<p className="text-zinc-500 bg-blue-50">');
  assert.deepEqual(v, [
    { line: 1, match: "text-zinc-500" },
    { line: 1, match: "bg-blue-50" },
  ]);
});

test("flags arbitrary hex colours", () => {
  assert.equal(findViolations('<body className="bg-[#F7F7F5]">').length, 1);
});

test("flags wide-tracked uppercase", () => {
  assert.equal(findViolations('<p className="text-xs uppercase tracking-wide">').length, 1);
});

test("allows design tokens", () => {
  assert.deepEqual(findViolations('<p className="bg-paper text-risk border-rule bg-accent text-muted">'), []);
});

test("reports line numbers", () => {
  assert.deepEqual(findViolations("ok\ntext-red-700"), [{ line: 2, match: "text-red-700" }]);
});

test("flags hex colours in SVG attributes", () => {
  assert.equal(findViolations('<svg fill="none" stroke="#52525B">').length, 1);
});

test("flags retired colours on accent and caret utilities", () => {
  assert.equal(findViolations('<input className="accent-blue-700 caret-zinc-900">').length, 2);
});

test("flags hex colours in quoted strings (inline styles, colour maps)", () => {
  assert.deepEqual(findViolations('const C = { bien: "#0aac23" };').map((v) => v.match), ['"#0aac23"']);
  assert.deepEqual(findViolations("style={{ color: '#14171F' }}").map((v) => v.match), ["'#14171F'"]);
  assert.equal(findViolations("--color-paper: #FAF9F6;").length, 0);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Dato } from "./CheckResult";

test("fact row puts the term before its value, as dl requires", () => {
  const html = renderToStaticMarkup(createElement(Dato, { n: 3, texto: "alertas" }));
  assert.ok(html.indexOf("<dt") < html.indexOf("<dd"), html);
});

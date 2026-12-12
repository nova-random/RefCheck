import assert from "node:assert/strict";
import { test } from "node:test";
import { progresoDe, type EventoAgente } from "./agente-progreso";

const t = (m: number) => `2026-12-12T18:${String(m).padStart(2, "0")}:00Z`;

test("each tool call lands on the claims the agent announced, and DONE closes them with the verdict", () => {
  const eventos: EventoAgente[] = [
    { type: "agent.mcp_tool_use", id: "u0", name: "profile_get", input: { profile_id: "irene-g" }, processed_at: t(0) },
    { type: "agent.message", text: "CHECKING e0-co, e0-dates: their Nova history", processed_at: t(1) },
    { type: "agent.mcp_tool_use", id: "u1", name: "profile_details", input: { profile_id: "irene-g", detail: "experiences" }, processed_at: t(2) },
    { type: "agent.mcp_tool_result", respuestaA: "u1", is_error: true, text: "HTTP 429 Too Many Requests", processed_at: t(3) },
    { type: "agent.tool_use", id: "u2", name: "web_search", input: { query: "Quantiva Madrid fintech" }, processed_at: t(4) },
    { type: "agent.message", text: "DONE e0-co: false — Not on their Nova history; BTG Pactual for those dates.\nDONE e0-dates: partial — 5 months off.", processed_at: t(5) },
    { type: "agent.message", text: "CHECKING logro-0: press", processed_at: t(6) },
    { type: "agent.tool_use", id: "u3", name: "web_fetch", input: { url: "https://example.com/news" }, processed_at: t(7) },
  ];
  const p = progresoDe(eventos, ["e0-co", "e0-dates", "logro-0", "e1-role"]);
  assert.equal(p.llamadas, 4);
  assert.equal(p.limitado, 1);
  assert.equal(p.lineas["e0-co"].estado, "hecha");
  assert.equal(p.lineas["e0-co"].veredicto, "false");
  assert.match(p.lineas["e0-co"].nota!, /BTG Pactual/);
  assert.equal(p.lineas["e0-dates"].veredicto, "partial");
  // The Nova call before any announcement is only in the activity log.
  assert.ok(p.lineas["e0-co"].pasos.some((x) => x.texto.includes("history") && x.ok === false));
  assert.ok(p.lineas["e0-co"].pasos.some((x) => x.texto.includes('"Quantiva Madrid fintech"')));
  assert.equal(p.lineas["logro-0"].estado, "revisando");
  assert.ok(p.lineas["logro-0"].pasos.some((x) => x.texto.startsWith("Opened https://example.com/news")));
  assert.equal(p.lineas["e1-role"].estado, "esperando");
  assert.deepEqual(p.actual, ["logro-0"]);
  assert.equal(p.actividad[0].texto.startsWith("Nova: read a Nova profile"), true);
});

test("announcements for ids it wasn't given are ignored", () => {
  const p = progresoDe([{ type: "agent.message", text: "CHECKING zz-9: x" }], ["e0-co"]);
  assert.equal(p.lineas["e0-co"].estado, "esperando");
  assert.deepEqual(p.actual, []);
});

test("the verdict can be bold or followed by any punctuation (as the live agent writes it)", () => {
  const p = progresoDe(
    [
      { type: "agent.message", text: "DONE logro-0: unverified. Nova has no profile for them." },
      { type: "agent.message", text: "**DONE** e0-co: **false**, invented employer" },
    ],
    ["logro-0", "e0-co"],
  );
  assert.equal(p.lineas["logro-0"].veredicto, "unverified");
  assert.equal(p.lineas["logro-0"].nota, "Nova has no profile for them.");
  assert.ok(p.actividad.some((x) => x.texto === "Finished: unverified — Nova has no profile for them."));
  assert.equal(p.lineas["e0-co"].veredicto, "false");
  assert.equal(p.lineas["e0-co"].nota, "invented employer");
});

test("a failed call says why, in a few words", () => {
  const p = progresoDe(
    [
      { type: "agent.message", text: "CHECKING e0-co: Nova" },
      { type: "agent.mcp_tool_use", id: "u1", name: "search_execute", input: { searchId: 1 } },
      { type: "agent.mcp_tool_result", respuestaA: "u1", is_error: true, text: "Failed to execute search: Search execution timed out" },
      { type: "agent.mcp_tool_use", id: "u2", name: "search_execute", input: { searchId: 1 } },
      { type: "agent.mcp_tool_result", respuestaA: "u2", is_error: true, text: "POST /me/searches/1/execute → 500 ER50000: Internal server error" },
    ],
    ["e0-co"],
  );
  const fallidos = p.lineas["e0-co"].pasos.filter((x) => x.ok === false).map((x) => x.motivo);
  assert.deepEqual(fallidos, ["timed out", "Nova server error"]);
});

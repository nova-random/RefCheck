// The view an AI chat draws for get_job_status and get_candidate (MCP Apps, "io.modelcontextprotocol/ui"): one
// self-contained HTML page with no outside requests. The host loads it in a sandboxed iframe and passes it the
// tool's structuredContent (lib/estado-mcp.ts) through the postMessage protocol below; ChatGPT passes the same data
// as window.openai.toolOutput. Colours mirror the tokens in app/globals.css, with a dark set for dark chats.
// Spec: https://github.com/modelcontextprotocol/ext-apps/blob/main/specification/2026-01-26/apps.mdx

export const URI_VISTA = "ui://refcheck/status-v1.html";
/** The view's address before the rename to RefCheck: chats that listed the tools back then still ask for it. */
export const URI_VISTA_ANTERIOR = "ui://fast-check/status-v1.html";
export const MIME_VISTA = "text/html;profile=mcp-app";

const CSS = String.raw`
:root {
  --paper: #FAF9F6; --surface: #FFFFFF; --ink: #111316; --muted: #5D6168; --rule: #E4E2DC;
  --accent: #0F4C5C; --accent-tint: #E6EFF1; --risk: #B42318; --risk-tint: #FBEAE8;
  --review: #B54708; --review-tint: #FDF1E4; --ok: #1E7A46; --ok-tint: #E8F3EC; --none: #5D6168; --none-tint: #F3F2EE;
  color-scheme: light;
}
:root[data-theme="dark"] {
  --paper: #141516; --surface: #1B1C1E; --ink: #ECEDEE; --muted: #A3A7AD; --rule: #2E3033;
  --accent: #7CC4D4; --accent-tint: #16323A; --risk: #F2877D; --risk-tint: #3A1D1A;
  --review: #F0B35E; --review-tint: #3A2A16; --ok: #74C997; --ok-tint: #17301F; --none: #A3A7AD; --none-tint: #26282B;
  color-scheme: dark;
}
* { box-sizing: border-box; }
html, body { margin: 0; background: transparent; }
body { font: 14px/1.45 var(--font-sans, system-ui, -apple-system, "Segoe UI", sans-serif); color: var(--ink); -webkit-font-smoothing: antialiased; }
#app { padding: 16px; background: var(--surface); }
.vacio { color: var(--muted); padding: 8px 0; }
.cabecera { display: flex; gap: 12px; align-items: flex-start; justify-content: space-between; }
h1 { font-size: 17px; line-height: 1.3; margin: 0; font-weight: 650; letter-spacing: -0.005em; }
h2 { font-size: 13px; margin: 20px 0 8px; font-weight: 650; }
.sub { color: var(--muted); font-size: 13px; margin-top: 2px; }
.boton { flex: none; font: inherit; font-size: 13px; font-weight: 550; color: var(--accent); background: none; border: 1px solid var(--rule);
  border-radius: 8px; padding: 5px 10px; cursor: pointer; white-space: nowrap; }
.boton:hover { background: var(--accent-tint); border-color: transparent; }
.boton:focus-visible, .fila:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.chip { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 550; padding: 2px 8px; border-radius: 999px; white-space: nowrap; }
.chip::before { content: ""; width: 6px; height: 6px; border-radius: 50%; background: currentColor; }
.t-ok { color: var(--ok); background: var(--ok-tint); } .t-review { color: var(--review); background: var(--review-tint); }
.t-risk { color: var(--risk); background: var(--risk-tint); } .t-none { color: var(--none); background: var(--none-tint); }
.t-accent { color: var(--accent); background: var(--accent-tint); }
.barra { display: flex; gap: 2px; height: 8px; margin: 14px 0 8px; }
.barra span { border-radius: 4px; min-width: 4px; }
.leyenda { display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: 12px; color: var(--muted); }
.leyenda b { color: var(--ink); font-weight: 600; }
.punto { display: inline-block; width: 8px; height: 8px; border-radius: 2px; margin-right: 6px; vertical-align: 0; }
.b-ok { background: var(--ok); } .b-review { background: var(--review); } .b-risk { background: var(--risk); }
.b-none { background: var(--rule); } .b-accent { background: var(--accent); }
.lista { margin-top: 16px; border-top: 1px solid var(--rule); }
.fila { display: block; width: 100%; text-align: left; font: inherit; color: inherit; background: none; border: 0;
  border-bottom: 1px solid var(--rule); padding: 12px 4px; cursor: pointer; }
.fila:hover { background: var(--paper); }
.l1 { display: flex; gap: 10px; align-items: baseline; justify-content: space-between; }
.nombre { font-weight: 600; }
.titular { color: var(--muted); font-size: 13px; }
.datos { display: flex; flex-wrap: wrap; gap: 4px 16px; margin-top: 6px; font-size: 12.5px; color: var(--muted); }
.datos b { color: var(--ink); font-weight: 500; font-variant-numeric: tabular-nums; }
.datos .veredicto { color: var(--ink); font-weight: 600; }
.siguiente { margin-top: 6px; font-size: 13px; }
.siguiente span { color: var(--muted); }
.resumen { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-top: 10px; }
.items { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--rule); }
.items li { padding: 8px 0; border-bottom: 1px solid var(--rule); }
.par { display: flex; gap: 12px; justify-content: space-between; align-items: baseline; }
.nota { color: var(--muted); font-size: 12.5px; margin-top: 3px; }
.cita { margin: 4px 0 0; padding-left: 10px; border-left: 2px solid var(--rule); color: var(--muted); font-size: 12.5px; }
.mini { font-size: 11px; font-weight: 600; color: var(--muted); margin-right: 6px; }
.acciones { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 16px; }
`;

const JS = String.raw`
(function () {
  var app = document.getElementById("app");
  var ultimo = 0, siguienteId = 1, pendientes = {};
  var enChatGPT = !!window.openai;

  function enviar(m) { window.parent.postMessage(m, "*"); }
  function pedir(method, params) {
    var id = siguienteId++;
    enviar({ jsonrpc: "2.0", id: id, method: method, params: params });
    return new Promise(function (ok, mal) { pendientes[id] = { ok: ok, mal: mal }; });
  }
  function avisar(method, params) { enviar({ jsonrpc: "2.0", method: method, params: params || {} }); }

  function tema(ctx) {
    if (!ctx) return;
    if (ctx.theme) document.documentElement.setAttribute("data-theme", ctx.theme);
    var v = ctx.styles && ctx.styles.variables;
    if (v && v["--font-sans"]) document.documentElement.style.setProperty("--font-sans", v["--font-sans"]);
  }
  if (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) document.documentElement.setAttribute("data-theme", "dark");

  function abrir(url) {
    if (enChatGPT && window.openai.openExternal) return window.openai.openExternal({ href: url });
    pedir("ui/open-link", { url: url }).catch(function () { window.open(url, "_blank", "noopener"); });
  }
  function preguntar(texto) {
    if (enChatGPT && window.openai.sendFollowUpMessage) return window.openai.sendFollowUpMessage({ prompt: texto });
    pedir("ui/message", { role: "user", content: [{ type: "text", text: texto }] }).catch(function () {});
  }

  function h(tag, attrs) {
    var el = document.createElement(tag);
    for (var k in attrs || {}) {
      if (k === "texto") el.textContent = attrs[k];
      else if (k === "clic") el.addEventListener("click", attrs[k]);
      else el.setAttribute(k, attrs[k]);
    }
    for (var i = 2; i < arguments.length; i++) {
      var hijo = arguments[i];
      if (hijo == null || hijo === false) continue;
      el.appendChild(typeof hijo === "string" ? document.createTextNode(hijo) : hijo);
    }
    return el;
  }
  function chip(c) { return h("span", { class: "chip t-" + c.tono, texto: c.texto }); }
  function dato(etiqueta, valor) { return h("span", null, etiqueta + " ", h("b", { texto: String(valor) })); }
  function plural(n, uno, varios) { return n + " " + (n === 1 ? uno : varios); }

  var NIVELES = [["alta", "Validate first", "risk"], ["media", "Validate", "review"], ["baja", "Ready", "ok"], ["sin_comprobar", "Not checked", "none"]];

  function puesto(d) {
    var c = d.cifras, total = c.candidatos || 1;
    var barra = h("div", { class: "barra", role: "img", "aria-label": NIVELES.map(function (n) { return c.porNivel[n[0]] + " " + n[1].toLowerCase(); }).join(", ") });
    var leyenda = h("div", { class: "leyenda" });
    NIVELES.forEach(function (n) {
      var k = c.porNivel[n[0]];
      if (!k) return;
      barra.appendChild(h("span", { class: "b-" + n[2], style: "flex:" + k / total }));
      leyenda.appendChild(h("span", null, h("i", { class: "punto b-" + n[2] }), n[1] + " ", h("b", { texto: String(k) })));
    });
    var lista = h("div", { class: "lista" });
    d.candidatos.forEach(function (x) {
      var l = x.lineas, r = x.referencias;
      lista.appendChild(h("button", { class: "fila", type: "button", title: "Open " + x.nombre + " in RefCheck", clic: function () { abrir(x.enlace); } },
        h("div", { class: "l1" },
          h("div", null, h("span", { class: "nombre", texto: x.nombre }), x.titular ? h("span", { class: "titular", texto: " · " + x.titular }) : null),
          chip(x.prioridad)),
        h("div", { class: "datos" },
          x.veredicto ? h("span", null, h("span", { class: "veredicto", texto: x.veredicto.texto }), " · " + x.veredicto.puntuacion + "/100") : h("span", { texto: x.comprobacion }),
          x.veredicto ? dato("CV lines", [[l.confirmadas, "confirmed"], [l.porConfirmar, "to confirm"], [l.contradichas, "contradicted"]]
            .filter(function (v) { return v[0]; }).map(function (v) { return v[0] + " " + v[1]; }).join(" · ") || "none") : null,
          x.requisitos.total ? dato("Requirements", x.requisitos.confirmados + "/" + x.requisitos.total + " confirmed") : null,
          r.pedidas ? dato("Referees", r.respondidas + "/" + r.pedidas + " answered" + (r.contradicen ? " · " + r.contradicen + " contradict" : "")) : null,
          x.agente ? h("span", { texto: x.agente.texto }) : null,
          x.simulado ? h("span", { texto: "Sample" }) : null),
        h("div", { class: "siguiente" }, h("span", { texto: "Next: " }), x.siguiente)));
    });
    return h("div", null,
      h("div", { class: "cabecera" },
        h("div", null, h("h1", { texto: d.puesto.titulo }),
          h("div", { class: "sub", texto: [d.puesto.lugar, plural(c.candidatos, "candidate", "candidates"), c.comprobados + " checked"].filter(Boolean).join(" · ") })),
        h("button", { class: "boton", type: "button", clic: function () { abrir(d.puesto.enlace); } }, "Open job")),
      c.candidatos ? barra : null, c.candidatos ? leyenda : null,
      c.candidatos ? lista : h("p", { class: "vacio", texto: "No candidates in this job yet." }));
  }

  function candidato(d) {
    var x = d.candidato;
    var partes = [
      h("div", { class: "cabecera" },
        h("div", null, h("h1", { texto: x.nombre }),
          h("div", { class: "sub", texto: [x.titular, x.ciudad, d.puesto.titulo + (x.simulado ? " (sample)" : "")].filter(Boolean).join(" · ") })),
        chip(x.prioridad)),
      h("div", { class: "resumen" },
        x.veredicto ? chip({ texto: x.veredicto.texto + " · " + x.veredicto.puntuacion + "/100", tono: x.veredicto.tono }) : h("span", { class: "sub", texto: x.comprobacion }),
        x.agente ? chip(x.agente) : null),
      h("div", { class: "siguiente" }, h("span", { texto: x.titularPrioridad + ". Next: " }), x.siguiente),
    ];
    function seccion(titulo, items) {
      if (!items.length) return;
      partes.push(h("h2", { texto: titulo }), h("ul", { class: "items" }, ...items));
    }
    seccion("CV lines", d.lineas.map(function (l) {
      return h("li", null, h("div", { class: "par" }, h("span", null, h("b", { texto: l.puesto }), " at " + l.empresa), chip(l.estado)),
        h("div", { class: "nota", texto: l.periodo + (l.quien ? " · " + plural(l.quien, "person", "people") + " can confirm" : "") }));
    }));
    seccion("Job requirements", d.requisitos.map(function (q) {
      return h("li", null, h("div", { class: "par" }, h("span", null, q.critico ? h("span", { class: "mini", texto: "MUST" }) : null, q.texto), chip(q.estado)),
        h("div", { class: "nota", texto: q.motivo }));
    }));
    if (d.agente) seccion("Verification agent · " + d.agente.detalle, d.agente.resultados.map(function (a) {
      return h("li", null, h("div", { class: "par" }, h("span", { texto: a.linea }), chip(a.estado)), a.encontrado ? h("div", { class: "nota", texto: a.encontrado }) : null);
    }));
    seccion("Reference check", d.referentes.map(function (r) {
      return h("li", null, h("div", { class: "par" }, h("span", null, h("b", { texto: r.nombre }), " · overlapped at " + r.empresa), chip(r.estado)),
        h("div", { class: "nota", texto: r.correo }),
        ...r.respuestas.map(function (q) {
          return h("div", { class: "nota" }, q.afirmacion + ": ", h("b", { texto: q.estado.texto }), q.cita ? h("p", { class: "cita", texto: "“" + q.cita + "”" }) : null);
        }));
    }));
    if (!d.referentes.length) partes.push(h("h2", { texto: "Reference check" }), h("p", { class: "vacio", texto: "Nobody asked yet." }));
    partes.push(h("div", { class: "acciones" },
      h("button", { class: "boton", type: "button", clic: function () { abrir(x.enlace); } }, "Open in RefCheck"),
      h("button", { class: "boton", type: "button", clic: function () { abrir(x.pdf); } }, "PDF report"),
      h("button", { class: "boton", type: "button", clic: function () { preguntar("Show the status of every candidate for " + d.puesto.titulo + " (job_id " + d.puesto.id + ")."); } }, "Whole job")));
    return h("div", null, ...partes);
  }

  function pintar(d) {
    if (!d || !d.vista) return;
    app.replaceChildren(d.vista === "puesto" ? puesto(d) : candidato(d));
    medir();
  }

  function medir() {
    var alto = Math.ceil(document.documentElement.getBoundingClientRect().height);
    if (alto === ultimo || enChatGPT) return;
    ultimo = alto;
    avisar("ui/notifications/size-changed", { width: Math.ceil(document.documentElement.scrollWidth), height: alto });
  }
  if (window.ResizeObserver) new ResizeObserver(medir).observe(document.documentElement);

  window.addEventListener("message", function (e) {
    if (e.source !== window.parent) return;
    var m = e.data;
    if (!m || m.jsonrpc !== "2.0") return;
    if (m.id != null && !m.method && pendientes[m.id]) {
      var p = pendientes[m.id];
      delete pendientes[m.id];
      return m.error ? p.mal(m.error) : p.ok(m.result);
    }
    if (m.method === "ui/notifications/tool-result") return pintar(m.params && m.params.structuredContent);
    if (m.method === "ui/notifications/host-context-changed") return tema(m.params);
    if (m.method === "ping" || m.method === "ui/resource-teardown") return enviar({ jsonrpc: "2.0", id: m.id, result: {} });
  });

  if (enChatGPT) {
    pintar(window.openai.toolOutput);
    window.addEventListener("openai:set_globals", function () { pintar(window.openai.toolOutput); });
    if (window.openai.theme) tema({ theme: window.openai.theme });
    return;
  }
  pedir("ui/initialize", {
    appCapabilities: { availableDisplayModes: ["inline"] },
    appInfo: { name: "RefCheck", version: "1.0.0" },
    protocolVersion: "2026-01-26",
  }).then(function (r) {
    tema(r && r.hostContext);
    avisar("ui/notifications/initialized");
    medir();
  });
})();
`;

export const VISTA_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>RefCheck</title>
<style>${CSS}</style>
</head>
<body>
<div id="app"><p class="vacio">Loading the validation status…</p></div>
<script>${JS}</script>
</body>
</html>`;

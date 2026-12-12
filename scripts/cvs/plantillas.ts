// HTML layouts for the generated CVs. Each one takes the same view and returns a full A4 page.
// They differ on purpose (columns, fonts, section order, date style) so the PDF reader is tested on variety.

export interface VistaEtapa {
  puesto: string;
  empresa: string;
  ciudad: string;
  fechas: string;
  desc: string;
  bullets: string[];
}

export interface Vista {
  nombre: string;
  titular: string;
  ciudad: string;
  email: string;
  resumen: string;
  exp: VistaEtapa[];
  formacion: string[];
  competencias: string[];
  idiomas: string[];
  color: string;
  /** Section titles, already in the CV's language. */
  t: { perfil: string; exp: string; form: string; comp: string; idi: string };
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const lista = (xs: string[]) => (xs.length ? `<ul>${xs.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "");
const pagina = (css: string, body: string) =>
  `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><style>@page{size:A4;margin:0}*{box-sizing:border-box}html,body{margin:0;padding:0}body{-webkit-print-color-adjust:exact;print-color-adjust:exact}ul{margin:4px 0 0;padding-left:18px}p{margin:0}${css}</style></head><body>${body}</body></html>`;
const seccion = (titulo: string, html: string) => (html ? `<section><h2>${esc(titulo)}</h2>${html}</section>` : "");

/** 1. Classic: serif, one column, centred header. */
function clasico(v: Vista): string {
  const exp = v.exp
    .map(
      (e) =>
        `<div class="e"><div class="l1"><b>${esc(e.puesto)}</b><span>${esc(e.fechas)}</span></div><div class="l2">${esc(e.empresa)}${e.ciudad ? `, ${esc(e.ciudad)}` : ""}</div>${e.desc ? `<p class="d">${esc(e.desc)}</p>` : ""}${lista(e.bullets)}</div>`,
    )
    .join("");
  return pagina(
    `body{font:11pt/1.4 Georgia,'Times New Roman',serif;color:#1c1c1c;padding:20mm 22mm}header{text-align:center;border-bottom:1.5px solid ${v.color};padding-bottom:10px;margin-bottom:14px}h1{font-size:22pt;margin:0;letter-spacing:.5px}header p{color:#444;margin-top:3px}h2{font-size:11pt;text-transform:uppercase;letter-spacing:1.5px;color:${v.color};margin:16px 0 6px}.e{margin-bottom:10px}.l1{display:flex;justify-content:space-between;gap:12px}.l1 span{white-space:nowrap;color:#444}.l2{font-style:italic}.d{color:#444;font-size:10pt}`,
    `<header><h1>${esc(v.nombre)}</h1><p>${esc(v.titular)}</p><p>${esc(v.ciudad)} · ${esc(v.email)}</p></header>${seccion(v.t.perfil, `<p>${esc(v.resumen)}</p>`)}${seccion(v.t.exp, exp)}${seccion(v.t.form, lista(v.formacion))}${seccion(v.t.comp, v.competencias.length ? `<p>${esc(v.competencias.join(" · "))}</p>` : "")}${seccion(v.t.idi, v.idiomas.length ? `<p>${esc(v.idiomas.join(" · "))}</p>` : "")}`,
  );
}

/** 2. Two columns: coloured sidebar with contact, skills and education. */
function dosColumnas(v: Vista): string {
  const exp = v.exp
    .map(
      (e) =>
        `<div class="e"><div class="f">${esc(e.fechas)}</div><b>${esc(e.puesto)}</b><div class="em">${esc(e.empresa)}${e.ciudad ? ` · ${esc(e.ciudad)}` : ""}</div>${e.desc ? `<p class="d">${esc(e.desc)}</p>` : ""}${lista(e.bullets)}</div>`,
    )
    .join("");
  const lado = (titulo: string, xs: string[]) => (xs.length ? `<h3>${esc(titulo)}</h3>${xs.map((x) => `<p>${esc(x)}</p>`).join("")}` : "");
  return pagina(
    `body{font:10pt/1.45 'Helvetica Neue',Helvetica,Arial,sans-serif;color:#222;display:flex;min-height:297mm}aside{width:68mm;background:${v.color};color:#fff;padding:18mm 8mm}aside h1{font-size:19pt;line-height:1.15;margin:0 0 6px}aside .tit{opacity:.9;margin-bottom:14px}aside h3{font-size:9pt;text-transform:uppercase;letter-spacing:1.2px;border-bottom:1px solid rgba(255,255,255,.5);padding-bottom:3px;margin:16px 0 6px}aside p{margin-bottom:3px;font-size:9.5pt}main{flex:1;padding:18mm 12mm}h2{font-size:12pt;color:${v.color};margin:0 0 8px;text-transform:uppercase;letter-spacing:1px}section{margin-bottom:16px}.e{margin-bottom:11px}.f{font-size:9pt;color:#666}.em{color:#444}.d{color:#666;font-size:9pt}`,
    `<aside><h1>${esc(v.nombre)}</h1><div class="tit">${esc(v.titular)}</div>${lado("Contacto", [v.ciudad, v.email])}${lado(v.t.comp, v.competencias)}${lado(v.t.idi, v.idiomas)}${lado(v.t.form, v.formacion)}</aside><main>${seccion(v.t.perfil, `<p>${esc(v.resumen)}</p>`)}${seccion(v.t.exp, exp)}</main>`,
  );
}

/** 3. Minimal: sans, wide margins, dates in a left gutter. */
function minimal(v: Vista): string {
  const exp = v.exp
    .map(
      (e) =>
        `<div class="e"><div class="f">${esc(e.fechas)}</div><div><b>${esc(e.puesto)}</b> — ${esc(e.empresa)}${e.ciudad ? ` (${esc(e.ciudad)})` : ""}${e.desc ? `<p class="d">${esc(e.desc)}</p>` : ""}${lista(e.bullets)}</div></div>`,
    )
    .join("");
  return pagina(
    `body{font:10.5pt/1.5 Avenir,'Gill Sans',Verdana,sans-serif;color:#2a2a2a;padding:24mm 24mm}h1{font-size:26pt;font-weight:300;margin:0}.sub{color:${v.color};margin:2px 0 2px;font-size:12pt}.c{color:#777;font-size:9.5pt;margin-bottom:18px}h2{font-size:9pt;font-weight:600;letter-spacing:2.5px;text-transform:uppercase;color:#888;margin:20px 0 8px}.e{display:grid;grid-template-columns:36mm 1fr;gap:6mm;margin-bottom:10px}.f{color:#888;font-size:9.5pt}.d{color:#777;font-size:9.5pt}`,
    `<h1>${esc(v.nombre)}</h1><div class="sub">${esc(v.titular)}</div><div class="c">${esc(v.ciudad)} · ${esc(v.email)}</div>${v.resumen ? `<p>${esc(v.resumen)}</p>` : ""}${seccion(v.t.exp, exp)}${seccion(v.t.form, lista(v.formacion))}${seccion(v.t.comp, v.competencias.length ? `<p>${esc(v.competencias.join(", "))}</p>` : "")}${seccion(v.t.idi, v.idiomas.length ? `<p>${esc(v.idiomas.join(", "))}</p>` : "")}`,
  );
}

/** 4. Europass-like: label column on the left, value on the right, education before experience. */
function europass(v: Vista): string {
  const fila = (k: string, html: string) => `<tr><th>${esc(k)}</th><td>${html}</td></tr>`;
  const exp = v.exp
    .map((e) =>
      fila(
        e.fechas,
        `<b>${esc(e.puesto)}</b><br>${esc(e.empresa)}${e.ciudad ? `, ${esc(e.ciudad)}` : ""}${e.desc ? `<br><span class="d">${esc(e.desc)}</span>` : ""}${lista(e.bullets)}`,
      ),
    )
    .join("");
  const bloque = (titulo: string, filas: string) => (filas ? `<tr class="h"><th></th><td>${esc(titulo)}</td></tr>${filas}` : "");
  return pagina(
    `body{font:10pt/1.4 Arial,Helvetica,sans-serif;color:#222;padding:16mm 16mm}.cab{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid ${v.color};padding-bottom:8px;margin-bottom:8px}.cab b{font-size:9pt;color:${v.color};letter-spacing:1px;text-transform:uppercase}h1{font-size:18pt;margin:0}table{width:100%;border-collapse:collapse}th{width:42mm;text-align:right;vertical-align:top;padding:4px 10px 6px 0;color:${v.color};font-weight:normal;font-size:9.5pt}td{vertical-align:top;padding:4px 0 6px 10px;border-left:1px solid #ccc}tr.h td{font-size:11pt;color:${v.color};font-weight:bold;text-transform:uppercase;padding-top:12px;border-left:none}.d{color:#666;font-size:9pt}`,
    `<div class="cab"><h1>${esc(v.nombre)}</h1><b>Curriculum vitae</b></div><table>${bloque("Información personal", fila("Puesto", esc(v.titular)) + fila("Residencia", esc(v.ciudad)) + fila("Correo", esc(v.email)))}${bloque(v.t.form, v.formacion.map((f) => fila("Titulación", esc(f))).join(""))}${bloque(v.t.exp, exp)}${bloque(v.t.comp, v.competencias.length ? fila("Áreas", esc(v.competencias.join(", "))) : "")}${bloque(v.t.idi, v.idiomas.length ? fila("Idiomas", esc(v.idiomas.join(", "))) : "")}${v.resumen ? bloque(v.t.perfil, fila("", esc(v.resumen))) : ""}</table>`,
  );
}

/** 5. Plain word-processor look: Times, underlined headings, everything as running text. */
function procesador(v: Vista): string {
  const exp = v.exp
    .map(
      (e) =>
        `<p class="e"><b>${esc(e.fechas)}: ${esc(e.puesto)}.</b> ${esc(e.empresa)}${e.ciudad ? ` (${esc(e.ciudad)})` : ""}.${e.desc ? ` ${esc(e.desc)}.` : ""}</p>${lista(e.bullets)}`,
    )
    .join("");
  return pagina(
    `body{font:12pt/1.35 'Times New Roman',Times,serif;color:#000;padding:25mm 25mm}h1{font-size:16pt;text-align:center;margin:0 0 4px;text-transform:uppercase}.c{text-align:center;margin-bottom:14px}h2{font-size:12pt;text-decoration:underline;text-transform:uppercase;margin:16px 0 6px}.e{margin:8px 0 0}ul{margin-bottom:4px}`,
    `<h1>Currículum vítae</h1><p class="c"><b>${esc(v.nombre)}</b><br>${esc(v.ciudad)} — ${esc(v.email)}</p>${seccion("Datos profesionales", `<p>${esc(v.titular)}.${v.resumen ? ` ${esc(v.resumen)}` : ""}</p>`)}${seccion(v.t.exp, exp)}${seccion(v.t.form, lista(v.formacion))}${seccion(v.t.idi, lista(v.idiomas))}${seccion(v.t.comp, lista(v.competencias))}`,
  );
}

/** 6. Compact technical: skills as chips at the top, tight spacing, monospace dates. */
function compacto(v: Vista): string {
  const exp = v.exp
    .map(
      (e) =>
        `<div class="e"><div class="l1"><span><b>${esc(e.empresa)}</b> · ${esc(e.puesto)}</span><code>${esc(e.fechas)}</code></div>${e.ciudad || e.desc ? `<div class="d">${esc([e.ciudad, e.desc].filter(Boolean).join(" · "))}</div>` : ""}${lista(e.bullets)}</div>`,
    )
    .join("");
  return pagina(
    `body{font:9.5pt/1.4 Verdana,Geneva,sans-serif;color:#1f2933;padding:14mm 16mm}header{display:flex;justify-content:space-between;align-items:baseline;border-bottom:2px solid ${v.color};padding-bottom:6px}h1{font-size:17pt;margin:0}header div{text-align:right;font-size:9pt;color:#52606d}.tit{color:${v.color};font-weight:bold;margin:6px 0}h2{font-size:9.5pt;background:#eef1f4;padding:3px 6px;margin:12px 0 6px;border-left:4px solid ${v.color}}.chips span{display:inline-block;border:1px solid #cbd2d9;border-radius:3px;padding:1px 6px;margin:0 4px 4px 0;font-size:8.5pt}.e{margin-bottom:8px}.l1{display:flex;justify-content:space-between;gap:10px}code{font:9pt Menlo,Courier,monospace;white-space:nowrap;color:#52606d}.d{color:#7b8794;font-size:8.5pt}`,
    `<header><h1>${esc(v.nombre)}</h1><div>${esc(v.ciudad)}<br>${esc(v.email)}</div></header><div class="tit">${esc(v.titular)}</div>${v.resumen ? `<p>${esc(v.resumen)}</p>` : ""}${seccion(v.t.comp, v.competencias.length ? `<div class="chips">${v.competencias.map((c) => `<span>${esc(c)}</span>`).join("")}</div>` : "")}${seccion(v.t.exp, exp)}${seccion(v.t.form, lista(v.formacion))}${seccion(v.t.idi, v.idiomas.length ? `<p>${esc(v.idiomas.join(" · "))}</p>` : "")}`,
  );
}

export const PLANTILLAS: { nombre: string; render: (v: Vista) => string }[] = [
  { nombre: "clasico", render: clasico },
  { nombre: "dos_columnas", render: dosColumnas },
  { nombre: "minimal", render: minimal },
  { nombre: "europass", render: europass },
  { nombre: "procesador", render: procesador },
  { nombre: "compacto", render: compacto },
];

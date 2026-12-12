// The referee invitation as an HTML email, in the Fast check style (DESIGN.md): report paper, ink type, one
// petrol pill for the one action, a 2px ink rule under the main fact, the record it is about in mono.
// Email clients ignore stylesheets and flexbox, so it is tables and inline styles; the plain text goes along
// as the fallback (lib/correo.ts).
import type { ContactoRef } from "./referentes";

const C = {
  paper: "#FAF9F6",
  surface: "#FFFFFF",
  ink: "#111316",
  muted: "#5D6168",
  rule: "#E4E2DC",
  accent: "#0F4C5C",
  review: "#B54708",
  reviewTint: "#FDF1E4",
};
const SANS = "'IBM Plex Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif";
const MONO = "'IBM Plex Mono', ui-monospace, Menlo, Consolas, monospace";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Paragraphs of the approved text, without the sign-off (the template signs it). */
function parrafos(cuerpo: string): { saludo: string | null; resto: string[]; firma: string[] } {
  const bloques = cuerpo.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  const saludo = bloques[0] && /,$/.test(bloques[0]) && bloques[0].length < 60 ? bloques.shift()! : null;
  const ultimo = bloques[bloques.length - 1] ?? "";
  const firma = /^thanks/i.test(ultimo) ? bloques.pop()!.split("\n") : [];
  return { saludo, resto: bloques, firma };
}

export interface OpcionesHtml {
  /** Demo redirect: the message was meant for someone else. */
  paraOriginal?: { nombre: string; direccion: string } | null;
}

export function htmlInvitacion(ct: ContactoRef, { paraOriginal = null }: OpcionesHtml = {}): string {
  const { saludo, resto, firma } = parrafos(ct.cuerpo);
  const p = (t: string, extra = "") =>
    `<p style="margin:0 0 16px;font-family:${SANS};font-size:15px;line-height:1.6;color:${C.ink};${extra}">${esc(t).replace(/\n/g, "<br>")}</p>`;

  const aviso = paraOriginal
    ? `<tr><td style="padding:0 0 16px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.reviewTint};border-radius:4px;">
          <tr><td style="padding:10px 14px;font-family:${SANS};font-size:13px;line-height:1.45;color:${C.review};">
            <span style="display:inline-block;width:8px;height:8px;background:${C.review};border-radius:1px;margin-right:8px;"></span>Demo redirect: this message was meant for ${esc(paraOriginal.nombre)} &lt;${esc(paraOriginal.direccion)}&gt;.
          </td></tr>
        </table>
      </td></tr>`
    : "";

  const boton = ct.enlace
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 12px;">
        <tr><td align="center" bgcolor="${C.accent}" style="border-radius:999px;background:${C.accent};">
          <a href="${esc(ct.enlace)}" target="_blank" style="display:inline-block;padding:13px 26px;font-family:${SANS};font-size:15px;font-weight:600;line-height:1.2;color:#FFFFFF;text-decoration:none;border-radius:999px;">Answer the questions</a>
        </td></tr>
      </table>
      <p style="margin:0 0 4px;font-family:${SANS};font-size:13px;line-height:1.45;color:${C.muted};">By chat or by voice, two or three minutes. You can stop whenever you like.</p>
      <p style="margin:0 0 24px;font-family:${SANS};font-size:13px;line-height:1.45;color:${C.muted};">If the button doesn't work, open this link:<br><a href="${esc(ct.enlace)}" style="color:${C.accent};word-break:break-all;">${esc(ct.enlace)}</a></p>`
    : "";

  const firmaHtml = firma.length
    ? `<p style="margin:0;font-family:${SANS};font-size:15px;line-height:1.6;color:${C.ink};">${firma.map(esc).join("<br>")}</p>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light">
<title>${esc(ct.asunto)}</title>
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;600;700&display=swap" rel="stylesheet">
<style>
  /* Phones: less padding, and the overlap dates go under the company. Clients without media queries keep the row. */
  @media only screen and (max-width: 480px) {
    .fc-tarjeta { padding: 24px 20px 22px !important; }
    .fc-titulo { font-size: 21px !important; }
    .fc-fila td { display: block !important; width: auto !important; text-align: left !important; }
    .fc-fila td.fc-fechas { padding-top: 0 !important; }
  }
</style>
</head>
<body style="margin:0;padding:0;background:${C.paper};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">A few short questions about your time at ${esc(ct.empresa)}. Two or three minutes, by chat or by voice.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.paper};">
  <tr><td align="center" style="padding:32px 16px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
      <tr><td style="padding:0 4px 16px;font-family:${SANS};font-size:17px;font-weight:700;letter-spacing:-0.01em;color:${C.ink};">Fast check</td></tr>
      ${aviso}
      <tr><td class="fc-tarjeta" style="background:${C.surface};border:1px solid ${C.rule};border-radius:8px;padding:32px 32px 28px;">
        <h1 class="fc-titulo" style="margin:0 0 14px;font-family:${SANS};font-size:24px;line-height:1.25;font-weight:700;letter-spacing:-0.02em;color:${C.ink};">A quick question about your time at ${esc(ct.empresa)}</h1>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px;"><tr><td style="border-top:2px solid ${C.ink};font-size:0;line-height:0;">&nbsp;</td></tr></table>
        ${saludo ? p(saludo) : ""}
        ${resto.map((t) => p(t)).join("\n        ")}
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 24px;border:1px solid ${C.rule};border-radius:4px;">
          <tr class="fc-fila">
            <td style="padding:12px 14px;font-family:${SANS};font-size:13px;line-height:1.45;color:${C.muted};">
              <span style="display:inline-block;width:8px;height:8px;border:1.5px solid ${C.ink};border-radius:1px;margin-right:8px;vertical-align:1px;"></span>About your time at <strong style="color:${C.ink};font-weight:600;">${esc(ct.empresa)}</strong>
            </td>
            <td class="fc-fechas" align="right" style="padding:12px 14px;font-family:${MONO};font-size:13px;color:${C.ink};white-space:nowrap;">${esc(ct.referente.coincidencia)}</td>
          </tr>
        </table>
        ${boton}
        ${firmaHtml}
      </td></tr>
      <tr><td style="padding:20px 4px 0;font-family:${SANS};font-size:12px;line-height:1.5;color:${C.muted};">
        Fast check confirms work history with the people who were there. We never tell you which company is hiring or for which job, and replies to this email are not read: please answer through the link.
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`;
}

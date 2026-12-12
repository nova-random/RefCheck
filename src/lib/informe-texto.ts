// A candidate's verification report as plain sections of text: what the MCP server's get_candidate answers and
// what the PDF report (lib/pdf.ts) prints, so both always say the same. It covers the CV check, the job's
// requirements, the verification agent's run and the reference check (who was asked, whether the email went out,
// and how each answer was read). The profile screen's printable report is a different thing (lib/informe.ts).
import { NOMBRE_HALLAZGO, type FilaCandidato } from "./dashboard";
import type { Prioridad } from "./priority";
import type { Clasificacion, ContactoRef } from "./referentes";
import type { ClaimedStage, CvClaims, EtapaResultado, Hallazgo, Referente, ResultadoCheck } from "./types";
import { informePdf } from "./pdf";
import type { CandidatoPos } from "./positions";

export const PRIORIDAD: Record<Prioridad["nivel"], string> = {
  alta: "Validate first",
  media: "Validate",
  baja: "Ready",
  sin_comprobar: "Not checked",
};
export const VEREDICTO: Record<ResultadoCheck["veredicto"], string> = { Consistente: "Consistent", Revisar: "Review", "Alto riesgo": "High risk" };
export const LINEA: Record<EtapaResultado["estado"], string> = {
  confirmada: "Confirmed by the network",
  corroborable: "Not in the records, but someone can confirm it",
  no_verificable: "Couldn't verify",
  contradicha: "Contradicted by the records",
};
export const COBERTURA = { confirmado: "Confirmed", por_confirmar: "To confirm", en_duda: "In doubt", sin_respaldo: "Not backed" } as const;
export const VIA: Record<Referente["via"], string> = { directa: "direct contact", dos_saltos: "two hops away", sin_camino: "in the network, no path" };
const RESPUESTA: Record<Clasificacion, string> = { confirma: "Confirms", matiza: "Qualifies", contradice: "Contradicts", no_sabe: "Doesn't know" };
const RESULTADO_AGENTE = { verified: "Verified", partial: "Partly verified", unverified: "Couldn't verify", false: "False" } as const;
const ESTADO_AGENTE = { en_cola: "Waiting for a free slot", corriendo: "Running", listo: "Done", error: "Failed" } as const;

export const periodo = (e: ClaimedStage) => `${e.inicio || "?"} – ${e.fin ?? "now"}`;
/** Ends a sentence with a full stop when it has none. */
export const frase = (s: string) => (/[.!?]$/.test(s.trim()) ? s.trim() : `${s.trim()}.`);
const corto = (s: string, n: number) => {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};
const fecha = (iso: string | undefined) => (iso ? iso.slice(0, 16).replace("T", " ") : "");

export function hallazgosTexto(hs: Hallazgo[], exp: ClaimedStage[]) {
  const serios = hs.filter((h) => h.nivel === "alerta" || h.nivel === "aviso");
  if (!serios.length) return ["- Nothing flagged: every line checked matches the records."];
  return serios.map((h) => {
    const donde = h.etapa !== null && exp[h.etapa] ? ` (${exp[h.etapa].puesto} at ${exp[h.etapa].empresa})` : "";
    return `- [${h.nivel === "alerta" ? "serious" : "warning"}] ${NOMBRE_HALLAZGO[h.codigo] ?? h.titulo}${donde}: ${h.detalle}`;
  });
}

export function lineasTexto(exp: ClaimedStage[], r: ResultadoCheck | null) {
  const estado = new Map((r?.etapas ?? []).map((e) => [e.etapa, e]));
  return exp.map((e, i) => {
    const s = estado.get(i);
    const quien = s?.referentes ? `, ${s.referentes} ${s.referentes === 1 ? "person" : "people"} can confirm` : "";
    return `- ${periodo(e)} · ${e.puesto} at ${e.empresa}: ${s ? LINEA[s.estado] : r ? LINEA.no_verificable : "not checked yet"}${quien}`;
  });
}

export function referentesTexto(rs: Referente[], max = 5) {
  if (!rs.length) return ["- Nobody in the network overlapped with them."];
  return rs.slice(0, max).map((r) => `- ${r.nombre}, ${r.rol_actual} at ${r.empresa}: overlapped ${r.coincidencia}; ${VIA[r.via]} (${r.detalle_via})`);
}

/** What a profile claim id (lib/profile.ts: "e2-role", "cert-0", "logro-1"…) refers to, in the CV's own words. */
export function nombreLinea(id: string, claims: CvClaims | null): string {
  if (!claims) return id;
  const etapa = /^e(\d+)-(co|role|dates|t\d+)$/.exec(id);
  if (etapa) {
    const e = claims.experiencias[Number(etapa[1])];
    if (!e) return id;
    const tipo = etapa[2];
    return tipo === "co" ? `Worked at ${e.empresa}` : tipo === "role" ? `${e.puesto} at ${e.empresa}` : tipo === "dates" ? `${e.empresa}: ${periodo(e)}` : `${e.empresa}: what they did there`;
  }
  const [, clase, n] = /^([a-z]+)-(\d+)$/.exec(id) ?? [];
  const k = Number(n);
  const valor =
    clase === "cert"
      ? claims.certificaciones?.[k]
      : clase === "lang"
        ? claims.idiomas?.[k] && `${claims.idiomas[k].idioma}${claims.idiomas[k].nivel ? ` (${claims.idiomas[k].nivel})` : ""}`
        : clase === "logro"
          ? claims.logros[k]
          : clase === "formacion" || clase === "edu"
            ? claims.formacion[k]
            : undefined;
  if (valor) return corto(valor, 90);
  if ((id === "years" || id === "anos") && claims.anos_experiencia_declarados != null) return `${claims.anos_experiencia_declarados} years of experience`;
  return clase === "pub" ? "Public footprint" : id;
}

/** The verification agent's run on the claims the records couldn't settle (lib/agente.ts). */
export function agenteTexto(c: CandidatoPos): string[] {
  const a = c.agente;
  if (!a) return ["- Not run for this CV: the records settled what they could, nothing was sent to the agent."];
  const nombre = (id: string) => nombreLinea(id, c.claims);
  const hechos = a.resultados ?? [];
  const partes = [
    `- ${ESTADO_AGENTE[a.estado]}${a.estado === "error" && a.error ? `: ${a.error}` : ""}. ${hechos.length} of ${a.lineas.length} open claims checked${a.guardado ? " (saved run)" : ""}.`,
  ];
  if (a.estado === "corriendo" && a.progreso?.actual.length) partes.push(`- Checking now: ${a.progreso.actual.map(nombre).join("; ")}.`);
  for (const r of hechos) partes.push(`- ${nombre(r.id)}: ${RESULTADO_AGENTE[r.status]}${r.found ? ` — ${corto(r.found, 200)}` : ""}`);
  if (a.colegas?.length) partes.push(`- Colleagues it found who overlapped with them: ${a.colegas.map((x) => x.nombre).join(", ")}.`);
  return partes;
}

function correoTexto(ct: ContactoRef): string {
  const dir = ct.email?.direccion ?? null;
  const origen = ct.email ? (ct.email.fuente === "deducido" ? "guessed from the usual pattern" : `found on ${ct.email.fuente === "nova" ? "the network" : "the web"}`) : "";
  const para = dir ? `${dir} (${origen})` : "no address";
  const e = ct.envio;
  if (!e) return ct.estado === "borrador" ? "  Email: not sent, still a draft." : `  Email: not sent yet. Address: ${para}.`;
  if (e.estado === "esperando_email") return "  Email: waiting for their address.";
  if (e.estado === "en_bandeja") return `  Email: not sent, kept in the outbox${e.error ? ` (${frase(e.error).slice(0, -1)})` : ""}. Address: ${para}.`;
  if (e.estado === "fallido") return `  Email: failed on ${fecha(e.en)}${e.error ? ` — ${e.error}` : ""}. Address: ${para}.`;
  const otro = dir && e.a && e.a.toLowerCase() !== dir.toLowerCase() ? ` instead of their own address, ${para}` : dir ? ` (${origen})` : "";
  return `  Email: sent on ${fecha(e.en)} to ${e.a}${otro}.`;
}

/** Who was asked to confirm the CV, whether their email went out, and how each of their answers was read. */
export function referenciasTexto(c: CandidatoPos, enlaces = true): string[] {
  const consentimiento = `Consent to contact referees: ${c.autorizacion === "si" ? "given" : c.autorizacion === "pedida" ? "asked, waiting" : "not asked"}.`;
  const cts = c.referentes ?? [];
  if (!cts.length) return [consentimiento, "- Nobody asked yet."];
  const partes = [consentimiento];
  for (const ct of cts) {
    const estado = ct.estado === "borrador" ? "draft, not sent" : ct.estado === "enviado" ? "invited, waiting for their answer" : `answered${ct.respuesta ? ` on ${fecha(ct.respuesta.en)}` : ""}`;
    partes.push(`- ${ct.referente.nombre}, overlapped at ${ct.empresa}: ${estado}.`, correoTexto(ct));
    for (const p of ct.preguntas)
      partes.push(`  · ${p.afirmacion}: ${p.respuesta ? `${RESPUESTA[p.respuesta.clasificacion]}${p.respuesta.cita ? ` — “${corto(p.respuesta.cita, 240)}”` : ""}` : "no answer yet"}`);
    if (enlaces && ct.enlace && ct.estado === "enviado") partes.push(`  Their answer link: ${ct.enlace}`);
  }
  return partes;
}

export interface Seccion {
  titulo: string;
  lineas: string[];
}

export interface Informe {
  titulo: string;
  resumen: string[];
  secciones: Seccion[];
}

/** Everything known about one candidate's verification, in the order a recruiter reads it. */
export function informeCandidato(f: FilaCandidato, { enlaces = true }: { enlaces?: boolean } = {}): Informe {
  const { c, p } = f;
  const r = c.resultado;
  const exp = c.claims?.experiencias ?? [];
  const secciones: Seccion[] = [{ titulo: "CV lines", lineas: exp.length ? lineasTexto(exp, r) : ["- No jobs read from the CV."] }];
  if (r) secciones.push({ titulo: "What the check flagged", lineas: hallazgosTexto(r.hallazgos, exp) });
  if (f.prioridad.coberturas.length)
    secciones.push({
      titulo: "Job requirements",
      lineas: f.prioridad.coberturas.map(
        (x) =>
          `- ${x.requisito.critico ? "[must] " : ""}${x.requisito.texto}: ${COBERTURA[x.estado]} — ${frase(x.motivo)}${x.referente ? ` Who can confirm: ${x.referente.nombre} (${VIA[x.referente.via]}).` : ""}`,
      ),
    });
  if (r) secciones.push({ titulo: "People in the network who overlapped with them", lineas: referentesTexto(r.referentes) });
  if (r) secciones.push({ titulo: "Verification agent", lineas: agenteTexto(c) });
  secciones.push({ titulo: "Reference check", lineas: referenciasTexto(c, enlaces) });
  return {
    titulo: `${c.nombre}${c.titular ? `, ${c.titular}` : ""}${c.ciudad ? ` (${c.ciudad})` : ""}`,
    resumen: [
      `Candidate for ${p.titulo}${f.simulado ? " · simulated sample" : ""}`,
      r ? `Verdict: ${VEREDICTO[r.veredicto]} · consistency score ${r.puntuacion}/100` : `Not checked yet (${c.estado}).`,
      `Priority: ${PRIORIDAD[f.prioridad.nivel]} — ${f.prioridad.titular}. Next step: ${f.prioridad.siguiente}.`,
    ],
    secciones,
  };
}

/** The report as the plain text an assistant reads. */
export function informeTexto(i: Informe): string {
  return [`${i.titulo} — ${i.resumen[0]}`, ...i.resumen.slice(1), ...i.secciones.flatMap((s) => ["", `${s.titulo}:`, ...s.lineas])].join("\n");
}

/** Where the app serves a candidate's PDF report (app/api/positions/[id]/candidates/[cid]/report). */
export const rutaPdf = (f: Pick<FilaCandidato, "c" | "p">) => `/api/positions/${f.p.id}/candidates/${f.c.id}/report`;

/** The report as a PDF. Without the referees' answer links: those are theirs, not for a file that gets forwarded. */
export function pdfCandidato(f: FilaCandidato): Uint8Array {
  const hoy = new Date().toISOString().slice(0, 10);
  return informePdf(informeCandidato(f, { enlaces: false }), { pie: `Fast check · verification report · ${f.p.titulo} · ${hoy}` });
}

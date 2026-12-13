// A checked candidate in the shape of the candidate profile screen (src/app/candidate-profile): the CV
// as claimed, with every checkable phrase tied to what we found, the career timeline as claimed vs as
// recorded, and interview questions for whatever doesn't hold. Built from the check result (stages,
// findings, people who can confirm), the recorded history in Nova's dataset and the background
// (education, certifications, languages, public footprint). Server only: it reads the dataset.
import type {
  Check,
  CvItem,
  CvSection,
  Perfil,
  Seg,
  Source,
  Stage,
  Status,
  TimelineEvent,
} from "@/app/candidate-profile/data";
import { antecedentes } from "./background";
import { aMeses } from "./checks";
import { historial, normalizar } from "./data";
import { prioridad, type EstadoRequisito } from "./priority";
import type { CandidatoPos, Posicion } from "./positions";
import type { CheckVerificado } from "./evaluar";
import { aplicarReferentes } from "./referentes";
import { exigirEvidencia } from "./revision";
import type { Etapa } from "./data";
import type { CvClaims, Hallazgo, Referente } from "./types";

const MESES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const HOY = 2026 + 11.5 / 12;

const mes = (ym: string | null | undefined) => {
  const m = aMeses(ym);
  return m === null ? null : `${MESES[m % 12]} ${Math.floor(m / 12)}`;
};
const rango = (ini: string, fin: string | null) =>
  `${mes(ini) ?? "?"} – ${fin ? (mes(fin) ?? fin) : "present"}`;
const decimal = (ym: string | null | undefined, porDefecto: number) => {
  const m = aMeses(ym);
  return m === null ? porDefecto : Math.floor(m / 12) + (m % 12) / 12;
};
const fecha = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Europe/Madrid",
  });

/** "historial R004#3" → the recorded stage it points to. */
function etapaRegistrada(h: Hallazgo[]): Etapa | null {
  for (const x of h)
    for (const ev of x.evidencia) {
      const m = /^historial (R\d+)#(\d+)$/.exec(ev);
      if (m) {
        const e = historial.find(
          (y) => y.persona_id === m[1] && String(y.orden) === m[2],
        );
        if (e) return e;
      }
    }
  return null;
}

const peor = (...ss: Status[]): Status =>
  (["false", "partial", "unverified", "verified"] as Status[]).find((s) =>
    ss.includes(s),
  ) ?? "verified";

const deNivel = (h: Hallazgo): Status =>
  h.nivel === "alerta"
    ? "false"
    : h.nivel === "aviso"
      ? "partial"
      : "unverified";

function fuenteReferente(r: Referente): Source {
  return {
    kind: "Network overlap",
    name: `${r.nombre}, ${r.rol_actual}`,
    detail: `Overlapped at ${r.empresa} (${r.coincidencia}). ${r.detalle_via}`,
  };
}

const historialNova = (e: Etapa): Source => ({
  kind: "Employment record",
  name: `${e.empresa}: employment record on Nova`,
  detail: `${e.puesto}, ${rango(e.inicio, e.fin || null)}.`,
});

/** The most confidence a verdict gets when its only sources are self-reported. */
export const TOPE_AUTODECLARADO = 60;

export function perfilDe(
  c: CandidatoPos,
  pos: Posicion,
  empresa: string,
  /** Checks against the companies' HR records (lib/perfil-verificado.ts); where they say more, they win. */
  evaluados?: CheckVerificado[] | null,
): Perfil | null {
  const claims = c.claims;
  const r = c.resultado;
  if (!claims || c.estado !== "listo") return null;
  if (!r) return perfilSinVerificar(c, claims, pos, empresa);
  const ant = antecedentes(c);

  const checks: Record<string, Check> = {};
  const checkOrder: string[] = [];
  const checkItem: Record<string, string> = {};
  const itemLabel: Record<string, string> = { summary: "Summary" };
  const events: TimelineEvent[] = [];
  const stages: Stage[] = [];

  const add = (item: string, ch: Check) => {
    checks[ch.id] = ch;
    checkOrder.push(ch.id);
    checkItem[ch.id] = item;
    return ch.id;
  };

  // —— summary: years of experience ——
  const headline: Seg[] = [];
  if (claims.titular) headline.push({ t: `${claims.titular}. ` });
  if (claims.anos_experiencia_declarados != null) {
    const anos = r.hallazgos.filter((h) => h.codigo === "ANOS_INFLADOS");
    const texto = `${claims.anos_experiencia_declarados} years of experience`;
    // The engine only compares when the CV has dated stages; without them nothing was checked.
    const comparado =
      r.candidato !== null &&
      claims.experiencias.some((e) => aMeses(e.inicio) !== null);
    const status = anos.length
      ? peor(...anos.map(deNivel))
      : comparado
        ? "verified"
        : "unverified";
    headline.push({
      t: texto,
      c: add("summary", {
        id: "years",
        label: texto,
        status,
        claimed: texto,
        found: anos.length
          ? anos.map((h) => h.detalle).join(" ")
          : comparado
            ? "Matches their career history and what they declared in their Nova profile."
            : "We don't have a dated career history to compare it with.",
        confidence: anos.length || comparado ? 90 : 0,
        method: [
          "Summed the time since the first stage on the CV.",
          "Compared it with the years they declared in their Nova profile.",
        ],
        sources:
          anos.length || comparado
            ? [
                {
                  kind: "Self-reported",
                  name: "Nova profile answers",
                  detail: "Declared years of experience.",
                },
              ]
            : [],
        question: anos.length
          ? `You say ${claims.anos_experiencia_declarados} years. Counting from when, and which roles are you including?`
          : undefined,
      }),
    });
    headline.push({ t: "." });
  }

  // —— experience, most recent first ——
  const experiencia: CvItem[] = [];
  const orden = claims.experiencias
    .map((x, i) => ({ x, i }))
    .sort((a, b) => (aMeses(b.x.inicio) ?? 0) - (aMeses(a.x.inicio) ?? 0));
  for (const { x, i } of orden) {
    const item = `e${i}`;
    itemLabel[item] = x.empresa;
    const hs = r.hallazgos.filter((h) => h.etapa === i);
    const de = (...cods: Hallazgo["codigo"][]) =>
      hs.filter((h) => cods.includes(h.codigo));
    const est = r.etapas.find((e) => e.etapa === i);
    const refs = r.referentes.filter((p) => p.etapa === i);
    const real = etapaRegistrada(hs);
    const fuentesRefs = refs.slice(0, 3).map(fuenteReferente);
    const quien = refs[0]
      ? `${refs[0].nombre} (${refs[0].rol_actual.toLowerCase()})`
      : null;

    // Company: did they work there?
    const noConsta = de("ETAPA_NO_EN_HISTORIAL", "EMPRESA_NO_ENCONTRADA");
    const existe = de("EMPRESA_VERIFICADA")[0];
    const coStatus: Status = noConsta.some((h) => h.nivel === "alerta")
      ? "false"
      : real
        ? "verified"
        : noConsta.length
          ? "partial"
          : "unverified";
    const co = add(item, {
      id: `${item}-co`,
      label: `Worked at ${x.empresa}`,
      status: coStatus,
      claimed: `${x.empresa}, ${rango(x.inicio, x.fin)}`,
      found: real
        ? `On record: ${real.puesto} at ${real.empresa}, ${rango(real.inicio, real.fin || null)}.`
        : noConsta.length
          ? noConsta.map((h) => h.detalle).join(" ")
          : existe
            ? `${existe.detalle} We don't have their employment record there.`
            : null,
      confidence: real ? 95 : noConsta.length ? 85 : 0,
      method: [
        "Looked up the employer in Nova's company registry.",
        r.candidato
          ? "Cross-checked with the candidate's recorded employment history."
          : "Couldn't identify the candidate in the network.",
        ...(refs.length
          ? [
              `Looked for people in the network who overlapped with them there: ${refs.length} found.`,
            ]
          : []),
      ],
      sources: [
        ...(real ? [historialNova(real)] : []),
        ...(existe
          ? [
              {
                kind: "Public registry",
                name: existe.detalle.split(":")[0],
                detail: existe.detalle,
              },
            ]
          : []),
        ...fuentesRefs,
      ],
      question:
        coStatus === "verified"
          ? undefined
          : coStatus === "false"
            ? `We couldn't find ${x.empresa} in your employment record. Which company was it, and who can confirm it?`
            : quien
              ? `Would you mind if we spoke to ${quien}, who overlapped with you at ${x.empresa}?`
              : `Who can confirm your time at ${x.empresa}?`,
    });

    // Title
    const titulo = de("TITULO_INFLADO");
    // The engine flags only titles that go up a level; a different job at the same level is still a mismatch.
    const mismo = real
      ? normalizar(real.puesto) === normalizar(x.puesto)
      : false;
    const roleStatus: Status = titulo.length
      ? peor(...titulo.map(deNivel))
      : real
        ? mismo
          ? "verified"
          : "partial"
        : "unverified";
    const role = add(item, {
      id: `${item}-role`,
      label: `Title: ${x.puesto}`,
      status: roleStatus,
      claimed: x.puesto,
      found: titulo.length
        ? titulo.map((h) => h.detalle).join(" ")
        : real
          ? mismo
            ? "Title matches."
            : `Job title in employment record: ${real.puesto}.`
          : null,
      confidence: titulo.length || real ? 90 : 0,
      method: [
        "Compared the claimed title with the verified job title.",
        "Checked for seniority inflation (e.g. technician to director).",
      ],
      sources: real ? [historialNova(real)] : fuentesRefs,
      question:
        roleStatus === "false" || roleStatus === "partial"
          ? `The record says "${real?.puesto ?? "a different title"}". What was your official title, and who did you report to?`
          : undefined,
    });

    // Dates (and anything else about the stage's time: overlaps, gaps, fast promotions)
    const fechas = de(
      "FECHAS_DISTINTAS",
      "SIGUE_ACTUAL_FALSO",
      "FECHAS_IMPOSIBLES",
      "SIN_FECHAS",
    );
    const dates = add(item, {
      id: `${item}-dates`,
      label: `Dates ${rango(x.inicio, x.fin)}`,
      status: fechas.length
        ? peor(...fechas.map(deNivel))
        : real
          ? "verified"
          : "unverified",
      claimed: rango(x.inicio, x.fin),
      found: fechas.length
        ? fechas.map((h) => h.detalle).join(" ")
        : real
          ? `Match the employment record: ${rango(real.inicio, real.fin || null)}.`
          : null,
      confidence: fechas.length || real ? 95 : 0,
      method: [
        "Compared claimed start/end with the employment record (more than 3 months apart counts).",
      ],
      sources: real ? [historialNova(real)] : [],
      question: fechas.length
        ? `Your CV says ${rango(x.inicio, x.fin)}; records show something else. What explains the difference?`
        : undefined,
    });
    for (const [k, h] of de(
      "SOLAPAMIENTO",
      "SALTO_SENIORITY",
      "HUECO",
    ).entries())
      add(item, {
        id: `${item}-t${k}`,
        label: h.titulo,
        status: h.nivel === "info" ? "unverified" : "partial",
        claimed: rango(x.inicio, x.fin),
        found: h.detalle,
        confidence: 80,
        method: [
          "Put the CV stages in order and looked for overlaps, gaps and promotions.",
        ],
        sources: [],
        question:
          h.codigo === "SOLAPAMIENTO"
            ? "Did you hold both jobs at once? Full-time or part-time?"
            : h.codigo === "HUECO"
              ? "What were you doing during that time?"
              : "How did that promotion come about, and what changed in your responsibilities?",
      });

    // A stage confirmed only by people who can vouch for it.
    if (!real && est?.estado === "corroborable" && quien)
      checks[co].found =
        `${checks[co].found ? `${checks[co].found} ` : ""}${refs.length} ${refs.length === 1 ? "person" : "people"} in the network can confirm it, the closest being ${quien}.`;

    experiencia.push({
      id: item,
      heading: [{ t: x.empresa, c: co }],
      sub: [{ t: x.puesto, c: role }],
      dates: [{ t: rango(x.inicio, x.fin), c: dates }],
      bullets: x.descripcion
        ? [[{ t: x.descripcion.replace(/\.?$/, ".") }]]
        : [],
    });

    // A stage without a start date can't be placed on the timeline.
    if (aMeses(x.inicio) !== null)
      stages.push({
        id: item,
        label: `${x.empresa} · ${x.puesto}`,
        claimed: [
          decimal(x.inicio, HOY - 1),
          x.fin ? decimal(x.fin, HOY) : HOY,
        ],
        found: real
          ? [
              decimal(real.inicio, HOY - 1),
              real.fin ? decimal(real.fin, HOY) : HOY,
            ]
          : null,
      });
  }
  stages.sort((a, b) => a.claimed[0] - b.claimed[0]);

  const sections: CvSection[] = [{ title: "Experience", items: experiencia }];

  // —— education ——
  if (ant?.estudios) {
    const e = ant.estudios;
    itemLabel.edu = "Education";
    const otros = claims.formacion
      .flatMap((f) => f.split(/\s\+\s/))
      .map((t) => t.trim())
      .filter((t) => t && t !== e.titulo);
    sections.push({
      title: "Education",
      items: [
        {
          id: "edu",
          heading: [
            {
              t: e.titulo,
              c: add("edu", {
                id: "edu-0",
                label: e.titulo,
                status:
                  e.estado === "acreditado"
                    ? "verified"
                    : e.estado === "no_coincide"
                      ? "partial"
                      : "unverified",
                claimed: claims.formacion.join(" · "),
                found: e.detalle,
                confidence: e.estado === "declarado" ? 0 : 90,
                method: [
                  "Looked up the degrees on record at the companies where they've worked.",
                ],
                sources:
                  e.estado === "declarado"
                    ? [
                        {
                          kind: "Self-reported",
                          name: "CV only",
                          detail: "No supporting document.",
                        },
                      ]
                    : [
                        {
                          kind: "Employment record",
                          name: "Degree on record",
                          detail: e.detalle,
                        },
                      ],
                question:
                  e.estado === "acreditado"
                    ? undefined
                    : e.estado === "no_coincide"
                      ? "Your employer has a different degree on record. Did you finish this one, and can you bring the certificate?"
                      : "Can you bring your degree certificate or academic transcript?",
              }),
            },
          ],
          sub: [],
          dates: [],
          bullets: otros.map((t) => [{ t }]),
        },
      ],
    });
  }

  // —— certifications and languages ——
  const certItems: Seg[][] = [];
  if (ant) {
    for (const [k, x] of ant.certificaciones.entries()) {
      const id = add("certs", {
        id: `cert-${k}`,
        label: x.nombre,
        // The register lookup is simulated: not finding one is a question, not proof of a lie.
        status:
          x.estado === "vigente"
            ? "verified"
            : x.estado === "caducada"
              ? "partial"
              : "unverified",
        claimed: x.nombre,
        found: x.detalle,
        confidence: x.estado === "sin_comprobar" ? 0 : 90,
        method:
          x.estado === "sin_comprobar"
            ? ["This person isn't in our data, so there was no registry to look it up in; the verification agent checks it."]
            : [`Looked up the certification in the ${x.emisor} public registry (simulated in the demo).`],
        sources:
          x.estado === "sin_comprobar"
            ? []
            : [
                {
                  kind: "Public registry",
                  name: `${x.emisor} certification registry (simulated)`,
                  detail: x.detalle,
                },
              ],
        question:
          x.estado === "sin_comprobar"
            ? `Where can we check your ${x.nombre} (issuer, credential ID or link)?`
            : x.estado === "vigente"
            ? undefined
            : x.estado === "caducada"
              ? `Your ${x.nombre} has lapsed. Do you plan to renew it?`
              : `We couldn't find your ${x.nombre} in the ${x.emisor} registry. What name or ID is it under?`,
      });
      certItems.push([{ t: x.nombre, c: id }]);
      const anios = [...x.detalle.matchAll(/\b(20\d\d)\b/g)].map((m) =>
        Number(m[1]),
      );
      const corto =
        /\b[A-Z]{2,}\b/.exec(x.nombre)?.[0] ??
        x.nombre
          .replace(
            /^(certificado|certificaci[oó]n|certified|professional)( (de|en|del))?\s+/i,
            "",
          )
          .split(" ")
          .slice(0, 2)
          .join(" ");
      if (anios[0])
        events.push({ at: anios[0] + 0.3, label: `${corto} granted`, check: id });
      if (x.estado === "caducada" && anios[1])
        events.push({
          at: anios[1] + 0.3,
          label: `${corto} lapses`,
          check: id,
        });
    }
    const idiomas = ant.idiomas.filter((i) => !/^(espa|spanish)/i.test(i.idioma));
    if (idiomas.length) {
      const segs: Seg[] = [{ t: "Languages: " }];
      for (const [k, i] of idiomas.entries()) {
        const texto = i.nivel ? `${i.idioma} (${i.nivel})` : i.idioma;
        if (k) segs.push({ t: ", " });
        // Only what someone has put in doubt is worth a mark; the rest is just what the CV says.
        if (i.estado !== "en_duda") {
          segs.push({ t: texto });
          continue;
        }
        segs.push({
          t: texto,
          c: add("certs", {
            id: `lang-${k}`,
            label: texto,
            status: i.estado === "en_duda" ? "partial" : "unverified",
            claimed: texto,
            found: i.detalle,
            confidence: i.estado === "en_duda" ? 75 : 0,
            method: [
              "Read the performance reviews from their previous employers.",
            ],
            sources:
              i.estado === "en_duda"
                ? [
                    {
                      kind: "Employment record",
                      name: "Performance review",
                      detail: i.detalle ?? "",
                    },
                  ]
                : [
                    {
                      kind: "Self-reported",
                      name: "CV only",
                      detail: "No certificate.",
                    },
                  ],
            question:
              i.estado === "en_duda"
                ? `Could we run part of the interview in ${i.idioma}?`
                : undefined,
          }),
        });
      }
      certItems.push(segs);
    }
  }
  if (certItems.length) {
    itemLabel.certs = "Certifications";
    sections.push({
      title: "Certifications & languages",
      items: [
        {
          id: "certs",
          heading: certItems[0],
          sub: [],
          dates: [],
          bullets: certItems.slice(1),
        },
      ],
    });
  }

  // —— public footprint: things anyone can find ——
  // —— achievements: checked against what their employers recorded, when evaluar.ts judged them ——
  const logros = (claims.logros ?? []).map((l) => l.trim()).filter(Boolean);
  if (logros.length) {
    itemLabel.logros = "Achievements";
    const juzgados = (evaluados ?? []).filter((e) => e.tipo === "logro");
    const seg = (l: string, k: number): Seg[] => {
      const e = juzgados.find((x) => x.claimed.trim() === l);
      if (!e) return [{ t: l }];
      const id = add("logros", {
        id: `logro-${k}`,
        label: e.label,
        status: e.status,
        claimed: e.claimed,
        found: e.found,
        confidence: e.confidence,
        method: e.method,
        sources: e.sources,
        ...(e.question ? { question: e.question } : {}),
      });
      return [{ t: l, c: id }];
    };
    const segs = logros.map(seg);
    sections.push({
      title: "Achievements",
      items: [{ id: "logros", heading: segs[0], sub: [], dates: [], bullets: segs.slice(1) }],
    });
  }

  // —— company, title and dates: the HR records (evaluar.ts) win over the network history ——
  if (evaluados?.length) {
    const porId = new Map(evaluados.map((e) => [e.id, e]));
    const tipo = { co: "empresa", role: "puesto", dates: "fechas" } as const;
    for (const id of checkOrder) {
      const m = /^(e\d+)-(co|role|dates)$/.exec(id);
      const e = m && porId.get(`${m[1]}-${tipo[m[2] as keyof typeof tipo]}`);
      // An "unverified" from the records says nothing new: keep what the engine found.
      if (!e || e.status === "unverified") continue;
      const prev = checks[id];
      const nombres = new Set(e.sources.map((x) => x.name));
      checks[id] = {
        ...prev,
        status: e.status,
        found: e.found ?? prev.found,
        confidence: e.confidence,
        method: e.method,
        sources: [...e.sources, ...prev.sources.filter((x) => !nombres.has(x.name))],
        question: e.status === "verified" ? undefined : (prev.question ?? e.question),
      };
    }
  }

  if (ant?.publico.length) {
    itemLabel.publico = "Public";
    const bullets = ant.publico.map((p, k) => {
      const id = add("publico", {
        id: `pub-${k}`,
        label: p.titulo,
        status: "verified",
        claimed: p.empresa ? `Their time at ${p.empresa}` : p.titulo,
        found: `${p.titulo} (${p.anio}).`,
        confidence: 80,
        method: [
          "Searched for their name in the press, public procurement, event videos and professional registers (simulated in the demo).",
        ],
        sources: [
          {
            kind:
              p.tipo === "concurso" || p.tipo === "registro"
                ? "Public registry"
                : "Public fact",
            name: p.fuente,
            detail: `${p.anio}`,
          },
        ],
      });
      events.push({
        at: p.anio + 0.5,
        label: {
          articulo: "Article",
          concurso: "Public contract",
          charla: "Talk",
          registro: "Professional register",
        }[p.tipo],
        check: id,
      });
      return [
        { t: `${p.anio} · ` },
        { t: p.titulo, c: id },
        { t: ` (${p.fuente})` },
      ];
    });
    sections.push({
      title: "Public information",
      items: [
        {
          id: "publico",
          heading: [{ t: "What anyone can find about them" }],
          sub: [],
          dates: [],
          bullets,
        },
      ],
    });
  }

  // —— reference check: what ex-colleagues answered ——
  aplicarReferentes(checks, c.referentes);
  // No verdict without evidence (flujo_verificacion.md).
  exigirEvidencia(checks);

  // Questions on what holds least, worst first, already in the guide.
  const rank = (s: Status) =>
    ["false", "partial", "unverified", "verified"].indexOf(s);
  const guide = checkOrder
    .filter((id) => checks[id].question && checks[id].status !== "unverified")
    .sort((a, b) => rank(checks[a].status) - rank(checks[b].status))
    .slice(0, 3);

  const nombre = claims.nombre || c.nombre;
  // A verdict that rests only on what the candidate declared (their CV or their profile answers) is never
  // more than a medium bet: no third party stands behind it.
  for (const ch of Object.values(checks)) {
    if (ch.sources.length && ch.sources.every((x) => x.kind === "Self-reported")) ch.confidence = Math.min(ch.confidence, TOPE_AUTODECLARADO);
  }

  return {
    job: {
      company: empresa,
      role: pos.titulo,
      appliedOn: fecha(c.creado),
      stage: "Screening",
    },
    candidate: {
      name: nombre,
      initials: nombre
        .split(/\s+/)
        .map((p) => p[0])
        .join("")
        .slice(0, 2)
        .toUpperCase(),
      location: claims.ciudad ?? "",
      headline: headline.length ? headline : [{ t: c.titular ?? "" }],
      checkedOn: fecha(c.comprobado ?? c.creado),
    },
    sections,
    checks,
    checkOrder,
    checkItem,
    itemLabel,
    stages,
    requisitos: requisitosDe(c, pos),
    events: espaciados(events, checks),
    guide,
  };
}

/**
 * The CV laid out as it is, with nothing checked: for CVs read while verification is off (see
 * VERIFICAR in server.ts). No marks, no questions, no timeline markers; every stage "as claimed".
 */
function perfilSinVerificar(c: CandidatoPos, claims: CvClaims, pos: Posicion, empresa: string): Perfil {
  const exps = claims.experiencias;
  const sections: CvSection[] = [
    {
      title: "Experience",
      items: exps.map((x, i) => ({
        id: `exp${i}`,
        heading: [{ t: x.empresa }],
        sub: [{ t: x.puesto + (x.ciudad ? ` · ${x.ciudad}` : "") }],
        dates: [{ t: rango(x.inicio, x.fin) }],
        bullets: x.descripcion ? [[{ t: x.descripcion.replace(/\.?$/, ".") }]] : [],
      })),
    },
  ];
  const lista = (title: string, id: string, ts: string[]) => {
    const xs = ts.map((t) => t.trim()).filter(Boolean);
    if (xs.length) sections.push({ title, items: [{ id, heading: [{ t: xs[0] }], sub: [], dates: [], bullets: xs.slice(1).map((t) => [{ t }]) }] });
  };
  lista("Education", "edu", claims.formacion);
  const idiomas = (claims.idiomas ?? []).map((l) => (l.nivel ? `${l.idioma} (${l.nivel})` : l.idioma));
  lista("Certifications & languages", "certs", [
    ...(claims.certificaciones ?? []),
    ...(idiomas.length ? [`Languages: ${idiomas.join(", ")}`] : []),
  ]);
  lista("Achievements", "logros", claims.logros ?? []);

  const stages: Stage[] = exps.flatMap((x, i) =>
    aMeses(x.inicio) === null
      ? []
      : [{ id: `exp${i}`, label: `${x.empresa} · ${x.puesto}`, claimed: [decimal(x.inicio, HOY - 1), x.fin ? decimal(x.fin, HOY) : HOY], found: null }],
  );
  const nombre = claims.nombre || c.nombre;
  return {
    job: { company: empresa, role: pos.titulo, appliedOn: fecha(c.creado), stage: "Screening" },
    candidate: {
      name: nombre,
      initials: nombre.split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase(),
      location: claims.ciudad ?? "",
      headline: [
        { t: [claims.titular, claims.anos_experiencia_declarados != null ? `${claims.anos_experiencia_declarados} years of experience` : null].filter(Boolean).join(". ") + "." },
      ],
      checkedOn: fecha(c.comprobado ?? c.creado),
    },
    sections,
    checks: {},
    checkOrder: [],
    checkItem: {},
    itemLabel: {},
    stages,
    events: [],
    guide: [],
  };
}

/** Timeline markers that don't sit on top of each other: what holds least first, at most 5. */
function espaciados(
  events: TimelineEvent[],
  checks: Record<string, Check>,
): TimelineEvent[] {
  const rank = (e: TimelineEvent) =>
    ["false", "partial", "unverified", "verified"].indexOf(
      checks[e.check].status,
    );
  const elegidos: TimelineEvent[] = [];
  for (const e of [...events].sort((a, b) => rank(a) - rank(b) || a.at - b.at))
    if (
      elegidos.length < 5 &&
      elegidos.every((x) => Math.abs(x.at - e.at) >= 1.5)
    )
      elegidos.push(e);
  return elegidos.sort((a, b) => a.at - b.at);
}

const ESTADO_REQ: Record<EstadoRequisito, Status> = {
  confirmado: "verified",
  por_confirmar: "unverified",
  en_duda: "partial",
  sin_respaldo: "unverified",
};

/** What the position needs, against this CV: the same reading that orders the position's table. */
function requisitosDe(c: CandidatoPos, pos: Posicion): Perfil["requisitos"] {
  if (!pos.requisitos.length) return undefined;
  return prioridad(c, pos.requisitos).coberturas.map((x) => ({
    texto: x.requisito.texto,
    critico: x.requisito.critico,
    status: ESTADO_REQ[x.estado],
    estado: {
      confirmado: "Confirmed",
      por_confirmar: "To confirm",
      en_duda: "In doubt",
      sin_respaldo: "Not mentioned",
    }[x.estado],
    motivo: x.motivo,
    quien:
      x.referente && x.estado !== "confirmado"
        ? `${x.referente.nombre}, ${x.referente.rol_actual.toLowerCase()}, can confirm it (they overlapped at ${x.referente.empresa}).`
        : null,
  }));
}

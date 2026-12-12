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
import type { Etapa } from "./data";
import type { Hallazgo, Referente } from "./types";

const MESES = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sep",
  "oct",
  "nov",
  "dic",
];
const HOY = 2026 + 11.5 / 12;

const mes = (ym: string | null | undefined) => {
  const m = aMeses(ym);
  return m === null ? null : `${MESES[m % 12]} ${Math.floor(m / 12)}`;
};
const rango = (ini: string, fin: string | null) =>
  `${mes(ini) ?? "?"} – ${fin ? (mes(fin) ?? fin) : "actualidad"}`;
const decimal = (ym: string | null | undefined, porDefecto: number) => {
  const m = aMeses(ym);
  return m === null ? porDefecto : Math.floor(m / 12) + (m % 12) / 12;
};
const fecha = (iso: string) =>
  new Date(iso).toLocaleDateString("es-ES", {
    day: "numeric",
    month: "long",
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
    kind: "Coincidencia en la red",
    name: `${r.nombre}, ${r.rol_actual}`,
    detail: `Coincidieron en ${r.empresa} (${r.coincidencia}). ${r.detalle_via}`,
  };
}

const historialNova = (e: Etapa): Source => ({
  kind: "Historial laboral",
  name: `${e.empresa}: historial registrado en Nova`,
  detail: `${e.puesto}, ${rango(e.inicio, e.fin || null)}.`,
});

export function perfilDe(
  c: CandidatoPos,
  pos: Posicion,
  empresa: string,
): Perfil | null {
  const claims = c.claims;
  const r = c.resultado;
  if (!claims || !r || c.estado !== "listo") return null;
  const ant = antecedentes(c);

  const checks: Record<string, Check> = {};
  const checkOrder: string[] = [];
  const checkItem: Record<string, string> = {};
  const itemLabel: Record<string, string> = { summary: "Resumen" };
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
    const texto = `${claims.anos_experiencia_declarados} años de experiencia`;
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
            ? "Cuadra con su trayectoria y con lo que declaró en su perfil de Nova."
            : "No tenemos su trayectoria con fechas para contrastarlo.",
        confidence: anos.length || comparado ? 90 : 0,
        method: [
          "Sumamos el tiempo desde su primera etapa del CV.",
          "Lo comparamos con los años que declaró en su perfil de Nova.",
        ],
        sources:
          anos.length || comparado
            ? [
                {
                  kind: "Perfil de Nova",
                  name: "Respuestas a Nova",
                  detail: "Años de experiencia declarados.",
                },
              ]
            : [],
        question: anos.length
          ? `Dices ${claims.anos_experiencia_declarados} años. ¿Desde cuándo cuentas y qué etapas incluyes?`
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
      label: `Trabajó en ${x.empresa}`,
      status: coStatus,
      claimed: `${x.empresa}, ${rango(x.inicio, x.fin)}`,
      found: real
        ? `Consta en su historial: ${real.puesto} en ${real.empresa}, ${rango(real.inicio, real.fin || null)}.`
        : noConsta.length
          ? noConsta.map((h) => h.detalle).join(" ")
          : existe
            ? `${existe.detalle} No tenemos su historial en ella.`
            : null,
      confidence: real ? 95 : noConsta.length ? 85 : 0,
      method: [
        "Buscamos la empresa en el registro de empresas de Nova.",
        r.candidato
          ? "La cruzamos con el historial laboral registrado del candidato."
          : "No hemos podido identificar al candidato en la red.",
        ...(refs.length
          ? [
              `Buscamos personas de la red que coincidieron con él o ella allí: ${refs.length}.`,
            ]
          : []),
      ],
      sources: [
        ...(real ? [historialNova(real)] : []),
        ...(existe
          ? [
              {
                kind: "Registro de empresas",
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
            ? `No encontramos ${x.empresa} en tu historial. ¿Qué empresa era y quién puede confirmarlo?`
            : quien
              ? `¿Te importa que hablemos con ${quien}, que coincidió contigo en ${x.empresa}?`
              : `¿Quién puede confirmar tu etapa en ${x.empresa}?`,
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
      label: `Puesto: ${x.puesto}`,
      status: roleStatus,
      claimed: x.puesto,
      found: titulo.length
        ? titulo.map((h) => h.detalle).join(" ")
        : real
          ? mismo
            ? "Coincide con el historial."
            : `El historial dice «${real.puesto}».`
          : null,
      confidence: titulo.length || real ? 90 : 0,
      method: [
        "Comparamos el puesto del CV con el registrado en su historial.",
        "Miramos si sube de nivel (p. ej. de técnico a director).",
      ],
      sources: real ? [historialNova(real)] : fuentesRefs,
      question:
        roleStatus === "false" || roleStatus === "partial"
          ? `El historial dice «${real?.puesto ?? "otro puesto"}». ¿Cuál era tu puesto oficial y a quién reportabas?`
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
      label: `Fechas ${rango(x.inicio, x.fin)}`,
      status: fechas.length
        ? peor(...fechas.map(deNivel))
        : real
          ? "verified"
          : "unverified",
      claimed: rango(x.inicio, x.fin),
      found: fechas.length
        ? fechas.map((h) => h.detalle).join(" ")
        : real
          ? `Coinciden con el historial: ${rango(real.inicio, real.fin || null)}.`
          : null,
      confidence: fechas.length || real ? 95 : 0,
      method: [
        "Comparamos inicio y fin con el historial registrado (más de 3 meses de diferencia cuenta).",
      ],
      sources: real ? [historialNova(real)] : [],
      question: fechas.length
        ? `Tu CV dice ${rango(x.inicio, x.fin)}; el registro dice otra cosa. ¿A qué se debe la diferencia?`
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
          "Ordenamos las etapas del CV y miramos solapes, huecos y ascensos.",
        ],
        sources: [],
        question:
          h.codigo === "SOLAPAMIENTO"
            ? "¿Compaginaste los dos trabajos? ¿Con qué dedicación?"
            : h.codigo === "HUECO"
              ? "¿Qué hiciste en ese tiempo?"
              : "¿Cómo fue ese ascenso y qué responsabilidades cambiaron?",
      });

    // A stage confirmed only by people who can vouch for it.
    if (!real && est?.estado === "corroborable" && quien)
      checks[co].found =
        `${checks[co].found ? `${checks[co].found} ` : ""}Pueden confirmarlo ${refs.length} ${refs.length === 1 ? "persona" : "personas"} de la red, la más cercana ${quien}.`;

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

  const sections: CvSection[] = [{ title: "Experiencia", items: experiencia }];

  // —— education ——
  if (ant?.estudios) {
    const e = ant.estudios;
    itemLabel.edu = "Formación";
    const otros = claims.formacion
      .flatMap((f) => f.split(/\s\+\s/))
      .map((t) => t.trim())
      .filter((t) => t && t !== e.titulo);
    sections.push({
      title: "Formación",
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
                  "Buscamos los títulos que tienen registrados las empresas donde ha trabajado.",
                ],
                sources:
                  e.estado === "declarado"
                    ? [
                        {
                          kind: "Lo dice el CV",
                          name: "Solo el CV",
                          detail: "Sin documento que lo respalde.",
                        },
                      ]
                    : [
                        {
                          kind: "Registro de la empresa",
                          name: "Titulación acreditada",
                          detail: e.detalle,
                        },
                      ],
                question:
                  e.estado === "acreditado"
                    ? undefined
                    : e.estado === "no_coincide"
                      ? "Tu empresa tiene registrado otro título. ¿Lo terminaste? ¿Puedes traer el título?"
                      : "¿Puedes traer el título o el certificado académico?",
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
        confidence: 90,
        method: [
          `Buscamos la certificación en el registro público de ${x.emisor} (simulado en la demo).`,
        ],
        sources: [
          {
            kind: "Registro público",
            name: `Registro de ${x.emisor} (simulado)`,
            detail: x.detalle,
          },
        ],
        question:
          x.estado === "vigente"
            ? undefined
            : x.estado === "caducada"
              ? `Tu ${x.nombre} ha caducado. ¿Piensas renovarla?`
              : `No encontramos tu ${x.nombre} en el registro de ${x.emisor}. ¿Con qué nombre o número está?`,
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
        events.push({ at: anios[0] + 0.3, label: corto, check: id });
      if (x.estado === "caducada" && anios[1])
        events.push({
          at: anios[1] + 0.3,
          label: `Caduca ${corto}`,
          check: id,
        });
    }
    const idiomas = ant.idiomas.filter((i) => !/^espa/i.test(i.idioma));
    if (idiomas.length) {
      const segs: Seg[] = [{ t: "Idiomas: " }];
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
              "Leímos las evaluaciones de desempeño de sus empresas anteriores.",
            ],
            sources:
              i.estado === "en_duda"
                ? [
                    {
                      kind: "Registro de la empresa",
                      name: "Evaluación de desempeño",
                      detail: i.detalle ?? "",
                    },
                  ]
                : [
                    {
                      kind: "Lo dice el CV",
                      name: "Solo el CV",
                      detail: "Sin certificado.",
                    },
                  ],
            question:
              i.estado === "en_duda"
                ? `¿Podemos hacer parte de la entrevista en ${i.idioma.toLowerCase()}?`
                : undefined,
          }),
        });
      }
      certItems.push(segs);
    }
  }
  if (certItems.length) {
    itemLabel.certs = "Certificaciones";
    sections.push({
      title: "Certificaciones e idiomas",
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
  if (ant?.publico.length) {
    itemLabel.publico = "Público";
    const bullets = ant.publico.map((p, k) => {
      const id = add("publico", {
        id: `pub-${k}`,
        label: p.titulo,
        status: "verified",
        claimed: p.empresa ? `Su etapa en ${p.empresa}` : p.titulo,
        found: `${p.titulo} (${p.anio}).`,
        confidence: 80,
        method: [
          "Buscamos su nombre en prensa, contratación pública, vídeos de eventos y colegios profesionales (simulado en la demo).",
        ],
        sources: [
          {
            kind:
              p.tipo === "concurso" || p.tipo === "registro"
                ? "Registro público"
                : "Dato público",
            name: p.fuente,
            detail: `${p.anio}`,
          },
        ],
      });
      events.push({
        at: p.anio + 0.5,
        label: {
          articulo: "Artículo",
          concurso: "Contrato público",
          charla: "Charla",
          registro: "Colegiación",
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
      title: "Información pública",
      items: [
        {
          id: "publico",
          heading: [{ t: "Lo que se encuentra de él o ella" }],
          sub: [],
          dates: [],
          bullets,
        },
      ],
    });
  }

  // Questions on what holds least, worst first, already in the guide.
  const rank = (s: Status) =>
    ["false", "partial", "unverified", "verified"].indexOf(s);
  const guide = checkOrder
    .filter((id) => checks[id].question && checks[id].status !== "unverified")
    .sort((a, b) => rank(checks[a].status) - rank(checks[b].status))
    .slice(0, 3);

  const nombre = claims.nombre || c.nombre;
  return {
    job: {
      company: empresa,
      role: pos.titulo,
      appliedOn: fecha(c.creado),
      stage: "Cribado",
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
      confirmado: "Confirmado",
      por_confirmar: "Por confirmar",
      en_duda: "En duda",
      sin_respaldo: "No lo menciona",
    }[x.estado],
    motivo: x.motivo,
    quien:
      x.referente && x.estado !== "confirmado"
        ? `Puede confirmarlo ${x.referente.nombre}, ${x.referente.rol_actual.toLowerCase()} (coincidieron en ${x.referente.empresa}).`
        : null,
  }));
}

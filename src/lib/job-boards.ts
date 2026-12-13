// Read a company's open positions from its public job board. Every source here is public and needs no key:
// only postings that are already published. Candidates need the customer's API key or a partnership.
import { XMLParser } from "fast-xml-parser";
import type { OfertaAgrupada, OfertaImportada } from "./positions";

export const PLATAFORMAS = ["personio", "greenhouse", "lever", "ashby", "workable", "smartrecruiters", "recruitee"] as const;
export type Plataforma = (typeof PLATAFORMAS)[number];

export class ErrorImportacion extends Error {}

const MAX_DESCRIPCION = 8000;

/** Accepts "derporis", "derporis.jobs.personio.de" or a full board URL, and returns the account slug. */
export function cuentaDe(plataforma: Plataforma, entrada: string): string {
  let s = entrada.trim().replace(/^https?:\/\//, "").replace(/\/+$/, "");
  const patrones: Partial<Record<Plataforma, RegExp>> = {
    personio: /^([a-z0-9-]+)\.jobs\.personio\.(?:de|com)/i,
    recruitee: /^([a-z0-9-]+)\.recruitee\.com/i,
    greenhouse: /(?:boards|job-boards)(?:\.eu)?\.greenhouse\.io\/([a-z0-9_-]+)/i,
    lever: /jobs(?:\.eu)?\.lever\.co\/([a-z0-9_.-]+)/i,
    ashby: /jobs\.ashbyhq\.com\/([a-z0-9_.%-]+)/i,
    workable: /apply\.workable\.com\/([a-z0-9_-]+)/i,
    smartrecruiters: /(?:jobs|careers)\.smartrecruiters\.com\/([a-z0-9_-]+)/i,
  };
  const m = patrones[plataforma]?.exec(s);
  if (m) s = decodeURIComponent(m[1]);
  if (!/^[a-z0-9][a-z0-9_.-]{0,80}$/i.test(s))
    throw new ErrorImportacion("Enter just the account name or the address of your careers page.");
  return s;
}

const ENTIDADES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
function decodificar(s: string): string {
  return s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const n = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : m;
    }
    return ENTIDADES[e.toLowerCase()] ?? m;
  });
}

/** HTML to readable plain text, keeping line breaks between blocks and list items. */
export function aTexto(html: string | null | undefined): string {
  if (!html) return "";
  let s = decodificar(html); // some APIs send escaped HTML
  s = s
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<li[^>]*>/gi, "\n• ")
    .replace(/<\/(p|div|h[1-6]|li|ul|ol|section|article)>|<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  return decodificar(s)
    .replace(/[ \t\f\v]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, MAX_DESCRIPCION);
}

async function pedir(url: string, como: "json" | "texto" = "json"): Promise<unknown> {
  let r: Response;
  try {
    r = await fetch(url, {
      headers: { accept: como === "json" ? "application/json" : "application/xml,text/xml,*/*", "user-agent": "RefCheck/0.1" },
      signal: AbortSignal.timeout(12000),
      cache: "no-store",
    });
  } catch {
    throw new ErrorImportacion("We couldn't connect to the platform. Try again in a moment.");
  }
  if (r.status === 404) throw new ErrorImportacion("There's no careers page with that name.");
  if (!r.ok) throw new ErrorImportacion(`The platform returned an error (${r.status}).`);
  return como === "json" ? r.json() : r.text();
}

const ubicacion = (...partes: (string | null | undefined)[]) =>
  partes.map((p) => p?.trim()).filter(Boolean).join(", ") || null;

type Lector = (cuenta: string) => Promise<OfertaImportada[]>;

const lectores: Record<Plataforma, Lector> = {
  async personio(cuenta) {
    const leer = async (idioma: string) => {
      let ultimo: unknown = null;
      for (const dominio of ["de", "com"]) {
        try {
          const xml = (await pedir(`https://${cuenta}.jobs.personio.${dominio}/xml${idioma}`, "texto")) as string;
          if (xml.includes("<workzag-jobs")) return { xml, dominio };
        } catch (e) {
          ultimo = e;
        }
      }
      throw ultimo ?? new ErrorImportacion("This Personio account doesn't publish its careers page as XML.");
    };
    const analizar = (xml: string, dominio: string) => {
      const doc = new XMLParser({ ignoreAttributes: true, parseTagValue: false }).parse(xml);
      const lista = [doc["workzag-jobs"]?.position ?? []].flat() as Record<string, unknown>[];
      return lista.map((p) => {
        const descr = [(p.jobDescriptions as { jobDescription?: unknown } | "")?.valueOf() && (p.jobDescriptions as { jobDescription?: unknown }).jobDescription]
          .flat()
          .filter(Boolean)
          .map((d) => {
            const x = d as { name?: string; value?: string };
            return `${x.name ? `${x.name}\n` : ""}${aTexto(x.value)}`;
          })
          .join("\n\n");
        // Without a description, the structured fields still tell Claude something.
        const meta = [
          p.seniority && `Seniority: ${p.seniority}`,
          p.occupation && `Occupation: ${String(p.occupation).replace(/_/g, " ")}`,
          p.schedule && `Schedule: ${p.schedule}`,
        ]
          .filter(Boolean)
          .join(" · ");
        const extra = [(p.additionalOffices as { office?: unknown } | undefined)?.office ?? []].flat() as string[];
        return {
          externalId: String(p.id),
          titulo: String(p.name ?? "").trim(),
          departamento: (p.department as string) || null,
          ubicacion: ubicacion(p.office as string, ...extra),
          descripcion: (descr || meta).slice(0, MAX_DESCRIPCION),
          url: (p.applyUrl as string) || `https://${cuenta}.jobs.personio.${dominio}/job/${p.id}`,
          conDescripcion: Boolean(descr),
        };
      });
    };
    let { xml, dominio } = await leer("?language=es");
    let ofertas = analizar(xml, dominio);
    // Postings are only described in the languages they were written in.
    if (ofertas.length && !ofertas.some((o) => o.conDescripcion)) {
      ({ xml, dominio } = await leer(""));
      ofertas = analizar(xml, dominio);
    }
    return ofertas.map((o) => ({ externalId: o.externalId, titulo: o.titulo, departamento: o.departamento, ubicacion: o.ubicacion, descripcion: o.descripcion, url: o.url }));
  },

  async greenhouse(cuenta) {
    const d = (await pedir(`https://boards-api.greenhouse.io/v1/boards/${cuenta}/jobs?content=true`)) as {
      jobs: { id: number; title: string; content?: string; absolute_url?: string; location?: { name?: string }; departments?: { name: string }[] }[];
    };
    return d.jobs.map((j) => ({
      externalId: String(j.id),
      titulo: j.title,
      departamento: j.departments?.[0]?.name ?? null,
      ubicacion: ubicacion(j.location?.name),
      descripcion: aTexto(j.content),
      url: j.absolute_url ?? null,
    }));
  },

  async lever(cuenta) {
    type L = {
      id: string;
      text: string;
      hostedUrl?: string;
      descriptionPlain?: string;
      additionalPlain?: string;
      lists?: { text: string; content: string }[];
      categories?: { location?: string; team?: string; department?: string };
    };
    let d: L[];
    try {
      d = (await pedir(`https://api.lever.co/v0/postings/${cuenta}?mode=json`)) as L[];
    } catch {
      d = (await pedir(`https://api.eu.lever.co/v0/postings/${cuenta}?mode=json`)) as L[];
    }
    return d.map((j) => ({
      externalId: j.id,
      titulo: j.text,
      departamento: j.categories?.department || j.categories?.team || null,
      ubicacion: ubicacion(j.categories?.location),
      descripcion: [j.descriptionPlain, ...(j.lists ?? []).map((l) => `${l.text}\n${aTexto(l.content)}`), j.additionalPlain]
        .filter(Boolean)
        .join("\n\n")
        .slice(0, MAX_DESCRIPCION),
      url: j.hostedUrl ?? null,
    }));
  },

  async ashby(cuenta) {
    const d = (await pedir(`https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(cuenta)}`)) as {
      jobs: { id: string; title: string; department?: string; team?: string; location?: string; descriptionPlain?: string; descriptionHtml?: string; jobUrl?: string; isListed?: boolean }[];
    };
    return d.jobs
      .filter((j) => j.isListed !== false)
      .map((j) => ({
        externalId: j.id,
        titulo: j.title,
        departamento: j.department || j.team || null,
        ubicacion: ubicacion(j.location),
        descripcion: (j.descriptionPlain || aTexto(j.descriptionHtml)).slice(0, MAX_DESCRIPCION),
        url: j.jobUrl ?? null,
      }));
  },

  async workable(cuenta) {
    const d = (await pedir(`https://www.workable.com/api/accounts/${cuenta}?details=true`)) as {
      jobs: { shortcode: string; title: string; department?: string; city?: string; country?: string; description?: string; requirements?: string; url?: string; application_url?: string }[];
    };
    return d.jobs.map((j) => ({
      externalId: j.shortcode,
      titulo: j.title,
      departamento: j.department || null,
      ubicacion: ubicacion(j.city, j.country),
      descripcion: aTexto(`${j.description ?? ""}${j.requirements ?? ""}`),
      url: j.url ?? j.application_url ?? null,
    }));
  },

  async smartrecruiters(cuenta) {
    type P = { id: string; name: string; department?: { label?: string }; location?: { city?: string; country?: string; remote?: boolean } };
    const d = (await pedir(`https://api.smartrecruiters.com/v1/companies/${cuenta}/postings?limit=50`)) as { content: P[] };
    // The list has no description: read the first postings in detail.
    return Promise.all(
      d.content.slice(0, 25).map(async (j) => {
        let descripcion = "";
        try {
          const det = (await pedir(`https://api.smartrecruiters.com/v1/companies/${cuenta}/postings/${j.id}`)) as {
            jobAd?: { sections?: Record<string, { title?: string; text?: string }> };
          };
          descripcion = aTexto(
            Object.values(det.jobAd?.sections ?? {})
              .map((x) => `<h3>${x.title ?? ""}</h3>${x.text ?? ""}`)
              .join(""),
          );
        } catch {
          // keep the posting without a description
        }
        return {
          externalId: j.id,
          titulo: j.name,
          departamento: j.department?.label || null,
          ubicacion: j.location?.remote ? "Remote" : ubicacion(j.location?.city, j.location?.country),
          descripcion,
          url: `https://jobs.smartrecruiters.com/${cuenta}/${j.id}`,
        };
      }),
    );
  },

  async recruitee(cuenta) {
    const d = (await pedir(`https://${cuenta}.recruitee.com/api/offers/`)) as {
      offers: { id: number; title: string; department?: string; location?: string; city?: string; country?: string; description?: string; requirements?: string; careers_url?: string; remote?: boolean }[];
    };
    return d.offers.map((j) => ({
      externalId: String(j.id),
      titulo: j.title,
      departamento: j.department || null,
      ubicacion: j.remote ? "Remote" : ubicacion(j.location || j.city, j.location ? null : j.country),
      descripcion: aTexto(`${j.description ?? ""}${j.requirements ?? ""}`),
      url: j.careers_url ?? null,
    }));
  },
};

const MAX_OFERTAS = 150;

export async function importarOfertas(
  plataforma: Plataforma,
  entrada: string,
): Promise<{ ofertas: OfertaImportada[]; total: number }> {
  const cuenta = cuentaDe(plataforma, entrada);
  const ofertas = (await lectores[plataforma](cuenta)).filter((o) => o.titulo);
  return { ofertas: ofertas.slice(0, MAX_OFERTAS), total: ofertas.length };
}

// —— InfoJobs and LinkedIn ——
// InfoJobs has a public offer API that needs free app credentials (HTTP Basic, client id and secret).
// LinkedIn has no API to read a company's postings (its Job Posting API is write-only, for partner ATSs).
// Without access, both are simulated as what usually happens in reality: the ATS syndicates the same
// postings to them. The simulated responses keep each platform's field names.

export const PLATAFORMAS_EXTRA = ["infojobs", "linkedin"] as const;
export type PlataformaExtra = (typeof PLATAFORMAS_EXTRA)[number];

function hashTexto(s: string): number {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return h;
}

/** Postings to fall back on when there is nothing to mirror. */
const CATALOGO: Omit<OfertaImportada, "externalId" | "url">[] = [
  {
    titulo: "Desarrollador/a backend Java",
    departamento: "Ingeniería",
    ubicacion: "Madrid",
    descripcion:
      "Buscamos una persona para el equipo de plataforma. Requisitos: al menos 3 años desarrollando backend en Java o Kotlin con Spring, experiencia con PostgreSQL y colas de mensajes. Valorable: experiencia en consultora o empresa de software de producto.",
  },
  {
    titulo: "Analista de datos",
    departamento: "Datos",
    ubicacion: "Madrid",
    descripcion:
      "Te unirás al equipo de datos. Requisitos: 2 años como analista de datos o business intelligence, SQL avanzado y Python. Valorable: experiencia en sector seguros o banca.",
  },
  {
    titulo: "Product manager",
    departamento: "Producto",
    ubicacion: "Barcelona",
    descripcion:
      "Llevarás un área de producto B2B. Requisitos: 3 años como product manager o product owner en empresa de software. Valorable: haber trabajado antes como ingeniero/a o en consultoría.",
  },
  {
    titulo: "QA automation engineer",
    departamento: "Ingeniería",
    ubicacion: "Remoto",
    descripcion:
      "Requisitos: 2 años automatizando pruebas (Cypress, Playwright o Selenium) y experiencia en integración continua. Valorable: experiencia previa como desarrollador/a.",
  },
];

const ESPANA = /espa[ñn]a|spain|madrid|barcelona|valencia|sevilla|bilbao|m[aá]laga|zaragoza|remot/i;

function espejo(plataforma: PlataformaExtra, cuenta: string, otras: OfertaImportada[]): OfertaImportada[] {
  let base = otras;
  // InfoJobs is a Spanish job board: companies post their Spanish openings there.
  if (plataforma === "infojobs") base = otras.filter((o) => ESPANA.test(o.ubicacion ?? ""));
  // Most, not all, postings get syndicated.
  base = base.filter((o) => hashTexto(`${plataforma}:${o.externalId}`) % 10 < 8).slice(0, 40);
  if (!base.length) {
    const h = hashTexto(`${plataforma}:${cuenta}`);
    base = CATALOGO.filter((_, i) => (h >> i) % 4 !== 0).map((o, i) => ({ ...o, externalId: `c${i}`, url: null }));
  }
  return base.map((o) => ({ ...o, externalId: String(hashTexto(`${plataforma}:${cuenta}:${o.titulo}:${o.externalId}`)) }));
}

/** InfoJobs offer list (api/9/offer) and offer detail (api/7/offer/{id}) shapes, as documented. */
function simularInfojobs(cuenta: string, ofertas: OfertaImportada[]) {
  const empresa = cuenta.replace(/[-_.]/g, " ").toUpperCase();
  const lista = {
    totalResults: ofertas.length,
    currentResults: ofertas.length,
    totalPages: 1,
    currentPage: 1,
    pageSize: 50,
    sortBy: "updated-desc",
    offers: ofertas.map((o) => {
      const id = hashTexto(o.externalId).toString(16).padStart(8, "0").repeat(4).slice(0, 30);
      const ciudad = o.ubicacion?.split(",")[0]?.trim() || "Madrid";
      return {
        id,
        title: o.titulo,
        province: { id: 33, value: ciudad },
        city: ciudad,
        link: `https://www.infojobs.net/${normalizarSlug(ciudad)}/${normalizarSlug(o.titulo)}/of-i${id}`,
        category: { id: 150, value: "Informática y telecomunicaciones" },
        contractType: { id: 1, value: "Indefinido" },
        workDay: { id: 1, value: "Completa" },
        experienceMin: { id: 3, value: "Al menos 2 años" },
        published: "2026-12-01T09:00:00.000Z",
        updated: "2026-12-10T09:00:00.000Z",
        author: { id: String(hashTexto(cuenta)).padStart(28, "7"), name: empresa, uri: `https://${normalizarSlug(cuenta)}.ofertas-trabajo.infojobs.net` },
        requirementMin: o.descripcion.slice(0, 400),
        applications: String(hashTexto(id) % 120),
        bold: false,
        executive: false,
        multiProvince: false,
        teleworking: { id: /remot/i.test(o.ubicacion ?? "") ? 2 : 3, value: /remot/i.test(o.ubicacion ?? "") ? "Solo teletrabajo" : "Híbrido" },
      };
    }),
  };
  const detalles = Object.fromEntries(
    lista.offers.map((x, i) => [x.id, { id: x.id, title: x.title, description: ofertas[i].descripcion, minRequirements: x.requirementMin, desiredRequirements: "", profile: { name: empresa } }]),
  );
  return { lista, detalles };
}

function normalizarSlug(s: string) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

interface ListaInfojobs {
  offers: { id: string; title: string; city?: string; province?: { value?: string }; link?: string; category?: { value?: string }; author?: { id?: string; name?: string; uri?: string }; requirementMin?: string }[];
}

function leerInfojobs(lista: ListaInfojobs, detalles: Record<string, { description?: string; minRequirements?: string; desiredRequirements?: string }>): OfertaImportada[] {
  return lista.offers.map((o) => {
    const d = detalles[o.id];
    return {
      externalId: o.id,
      titulo: o.title,
      departamento: o.category?.value ?? null,
      ubicacion: ubicacion(o.city, o.province?.value !== o.city ? o.province?.value : null),
      descripcion: aTexto(
        [d?.description, d?.minRequirements ?? o.requirementMin, d?.desiredRequirements].filter(Boolean).join("\n\n"),
      ).slice(0, MAX_DESCRIPCION),
      url: o.link ?? null,
    };
  });
}

async function infojobsReal(cuenta: string, id: string, secreto: string): Promise<OfertaImportada[]> {
  const auth = `Basic ${Buffer.from(`${id}:${secreto}`).toString("base64")}`;
  const pedirIj = async (url: string) => {
    const r = await fetch(url, { headers: { authorization: auth, accept: "application/json" }, signal: AbortSignal.timeout(12000), cache: "no-store" });
    if (r.status === 401) throw new ErrorImportacion("InfoJobs doesn't accept the INFOJOBS_CLIENT_ID and INFOJOBS_CLIENT_SECRET credentials.");
    if (!r.ok) throw new ErrorImportacion(`InfoJobs returned an error (${r.status}).`);
    return r.json();
  };
  // A company is filtered by its public profile code (employerId); a name goes through the keyword search.
  const sub = /^([a-z0-9-]+)\.ofertas-trabajo\.infojobs\.net/i.exec(cuenta.replace(/^https?:\/\//, ""))?.[1];
  const nombre = sub ?? cuenta;
  const porCodigo = /^\d{10,}$/.test(cuenta) || /^[A-Z0-9]{2,12}$/.test(cuenta);
  const lista = (await pedirIj(
    `https://api.infojobs.net/api/9/offer?maxResults=50&${porCodigo ? `employerId=${encodeURIComponent(cuenta)}` : `q=${encodeURIComponent(nombre)}`}`,
  )) as ListaInfojobs;
  const clave = normalizarSlug(nombre).replace(/-/g, "");
  const propias = porCodigo
    ? lista.offers
    : lista.offers.filter((o) => normalizarSlug(`${o.author?.name ?? ""} ${o.author?.uri ?? ""}`).replace(/-/g, "").includes(clave));
  const detalles: Record<string, object> = {};
  await Promise.all(
    propias.slice(0, 25).map(async (o) => {
      detalles[o.id] = await pedirIj(`https://api.infojobs.net/api/7/offer/${encodeURIComponent(o.id)}`).catch(() => ({}));
    }),
  );
  return leerInfojobs({ offers: propias }, detalles);
}

// —— LinkedIn through Apify ——
// LinkedIn has no open API for a company's postings, so with an Apify token we run two of its
// public-page scrapers: one turns the company page into LinkedIn's numeric id, the other lists the
// jobs posted by that id. Each run takes 10–60 s and costs a few cents on the Apify account.

const APIFY = "https://api.apify.com/v2/acts";
const idsLinkedin = new Map<string, { id: string; nombre: string }>();

async function apify<T>(actor: string, entrada: object, token: string, segundos = 120): Promise<T[]> {
  const r = await fetch(`${APIFY}/${actor}/run-sync-get-dataset-items?timeout=${segundos}`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify(entrada),
    signal: AbortSignal.timeout((segundos + 15) * 1000),
    cache: "no-store",
  }).catch((e: unknown) => {
    throw new ErrorImportacion(e instanceof Error && e.name === "TimeoutError" ? "LinkedIn took too long to answer. Try again." : "Couldn't reach Apify.");
  });
  if (r.status === 401 || r.status === 403) throw new ErrorImportacion("Apify doesn't accept the APIFY_API_KEY token.");
  if (r.status === 402) throw new ErrorImportacion("The Apify account has run out of credit.");
  if (!r.ok) throw new ErrorImportacion(`Apify returned an error (${r.status}).`);
  const d: unknown = await r.json();
  return Array.isArray(d) ? (d as T[]) : [];
}

/** "nova", "linkedin.com/company/nova/jobs/", a jobs search with f_C=9509, or the id itself. */
async function empresaLinkedin(entrada: string, token: string): Promise<{ id: string; nombre: string }> {
  const s = entrada.trim();
  const id = /^\d+$/.test(s) ? s : /[?&]f_C=(\d+)/.exec(s)?.[1];
  if (id) return { id, nombre: s };
  const slug = /linkedin\.com\/(?:company|showcase)\/([^/?#]+)/i.exec(s)?.[1];
  const clave = (slug ?? s).toLowerCase();
  const guardada = idsLinkedin.get(clave);
  if (guardada) return guardada;
  const [e] = await apify<{ id?: string | number; name?: string }>(
    "harvestapi~linkedin-company",
    slug ? { companies: [`https://www.linkedin.com/company/${slug}/`] } : { searches: [s] },
    token,
    90,
  );
  if (!e?.id) throw new ErrorImportacion(`We couldn't find "${s}" on LinkedIn. Paste your company page address, like linkedin.com/company/yourcompany.`);
  const encontrada = { id: String(e.id), nombre: e.name ?? s };
  idsLinkedin.set(clave, encontrada);
  return encontrada;
}

interface EmpleoLinkedin {
  id?: string;
  title?: string;
  companyName?: string;
  location?: string;
  descriptionText?: string;
  link?: string;
  employmentType?: string;
  seniorityLevel?: string;
}

// Each run costs credit, so a company's postings are kept in memory for six hours (per server instance).
// Across instances and restarts, cache-importaciones.ts keeps what each account returned.
const ultimas = new Map<string, { en: number; ofertas: OfertaImportada[] }>();
const VIGENCIA = 6 * 60 * 60 * 1000;
async function recordadas(clave: string, traer: () => Promise<OfertaImportada[]>): Promise<OfertaImportada[]> {
  const guardadas = ultimas.get(clave);
  if (guardadas && Date.now() - guardadas.en < VIGENCIA) return guardadas.ofertas;
  const ofertas = await traer();
  ultimas.set(clave, { en: Date.now(), ofertas });
  return ofertas;
}

const tokenApify = () => process.env.APIFY_API_KEY?.trim() || process.env.APIFY_TOKEN?.trim() || null;

async function linkedinReal(entrada: string, token: string): Promise<OfertaImportada[]> {
  const empresa = await empresaLinkedin(entrada, token);
  return recordadas(`linkedin:${empresa.id}`, () => empleosLinkedin(empresa.id, token));
}

// —— InfoJobs through Apify ——
// Searched by company name; only the postings whose employer matches are kept.

interface EmpleoInfojobs {
  jobId?: string;
  title?: string;
  companyName?: string;
  companyProfileUrl?: string;
  city?: string;
  province?: { label?: string } | string;
  category?: string;
  description?: string;
  requiredSkills?: string[];
  minimumExperience?: string;
  minimumStudies?: string;
  requiredLanguages?: ({ name?: string; level?: string } | string)[];
  jobUrl?: string;
}

async function infojobsApify(entrada: string, token: string): Promise<OfertaImportada[]> {
  const s = entrada.trim().replace(/^https?:\/\//, "");
  const sub = /^([a-z0-9-]+)\.ofertas-trabajo\.infojobs\.net/i.exec(s)?.[1]?.toLowerCase();
  const nombre = sub ?? s;
  const clave = normalizarSlug(nombre).replace(/-/g, "");
  return recordadas(`infojobs:${clave}`, async () => {
    const empleos = await apify<EmpleoInfojobs>(
      "memo23~infojobs-scraper",
      { query: nombre, maxItems: 40, includeDescription: true, descriptionMaxLength: MAX_DESCRIPCION, excludeEmptyFields: true },
      token,
    );
    const suyos = empleos.filter((e) =>
      sub
        ? (e.companyProfileUrl ?? "").toLowerCase().includes(`//${sub}.`)
        : normalizarSlug(e.companyName ?? "").replace(/-/g, "").includes(clave),
    );
    if (empleos.length && !suyos.length)
      throw new ErrorImportacion(`No postings on InfoJobs by a company called "${nombre}". Paste your company page, like yourcompany.ofertas-trabajo.infojobs.net.`);
    return suyos
      .filter((e) => e.jobId && e.title)
      .map((e) => ({
        externalId: e.jobId!,
        titulo: e.title!,
        departamento: e.category ?? null,
        ubicacion: (() => {
          const provincia = typeof e.province === "string" ? e.province : e.province?.label;
          return ubicacion(e.city, provincia !== e.city ? provincia : null);
        })(),
        descripcion: [
          aTexto(e.description ?? ""),
          e.minimumExperience && `Experiencia mínima: ${e.minimumExperience}`,
          e.minimumStudies && `Estudios mínimos: ${e.minimumStudies}`,
          e.requiredSkills?.length && `Conocimientos: ${e.requiredSkills.join(", ")}`,
          e.requiredLanguages?.length &&
            `Idiomas: ${e.requiredLanguages.map((l) => (typeof l === "string" ? l : [l.name, l.level].filter(Boolean).join(" "))).join(", ")}`,
        ]
          .filter(Boolean)
          .join("\n\n")
          .slice(0, MAX_DESCRIPCION),
        url: e.jobUrl ?? null,
      }));
  });
}

async function empleosLinkedin(id: string, token: string): Promise<OfertaImportada[]> {
  const empresa = { id };
  const empleos = await apify<EmpleoLinkedin>(
    "curious_coder~linkedin-jobs-scraper",
    { companyIds: [empresa.id], limitPerSource: 50, scrapeCompany: false },
    token,
  );
  return empleos
    .filter((e) => e.id && e.title)
    .map((e) => ({
      externalId: e.id!,
      titulo: e.title!,
      departamento: null,
      ubicacion: e.location ?? null,
      descripcion: aTexto(e.descriptionText ?? "").slice(0, MAX_DESCRIPCION),
      // Without the tracking parameters LinkedIn adds to every search result.
      url: e.link ? `https://www.linkedin.com/jobs/view/${e.id}/` : null,
    }));
}

/** LinkedIn Job Posting API fields (the shape partner ATSs send), used for the simulated feed. */
function simularLinkedin(cuenta: string, ofertas: OfertaImportada[]) {
  return {
    elements: ofertas.map((o) => ({
      externalJobPostingId: o.externalId,
      jobPostingOperationType: "CREATE",
      integrationContext: `urn:li:organization:${hashTexto(cuenta) % 100000000}`,
      title: o.titulo,
      description: o.descripcion,
      location: o.ubicacion ?? "España",
      workplaceTypes: [/remot/i.test(o.ubicacion ?? "") ? "remote" : "hybrid"],
      employmentStatus: "FULL_TIME",
      listedAt: 1796112000000,
      companyApplyUrl: o.url ?? `https://www.linkedin.com/jobs/view/${hashTexto(o.externalId)}`,
    })),
  };
}

export interface ResultadoPlataforma {
  plataforma: Plataforma | PlataformaExtra;
  cuenta: string;
  modo: "real" | "simulado";
  total: number;
  error: string | null;
  ofertas: OfertaImportada[];
}

/** InfoJobs or LinkedIn: real when there is access, otherwise mirrored from the company's other postings. */
export async function importarExtra(plataforma: PlataformaExtra, entrada: string, otras: OfertaImportada[]): Promise<ResultadoPlataforma> {
  const cuenta = entrada.trim();
  if (!cuenta) throw new ErrorImportacion("Enter your company name.");
  if (plataforma === "infojobs") {
    const id = process.env.INFOJOBS_CLIENT_ID?.trim();
    const secreto = process.env.INFOJOBS_CLIENT_SECRET?.trim();
    if (id && secreto) {
      const ofertas = await infojobsReal(cuenta, id, secreto);
      return { plataforma, cuenta, modo: "real", total: ofertas.length, error: null, ofertas };
    }
    const token = tokenApify();
    if (token) {
      const ofertas = await infojobsApify(cuenta, token);
      return { plataforma, cuenta, modo: "real", total: ofertas.length, error: null, ofertas };
    }
    const fuente = espejo("infojobs", cuenta, otras);
    const { lista, detalles } = simularInfojobs(cuenta, fuente);
    const ofertas = leerInfojobs(lista, detalles);
    return { plataforma, cuenta, modo: "simulado", total: ofertas.length, error: null, ofertas };
  }
  const apifyToken = tokenApify();
  if (apifyToken) {
    const ofertas = await linkedinReal(cuenta, apifyToken);
    return { plataforma, cuenta, modo: "real", total: ofertas.length, error: null, ofertas };
  }
  const bruto = simularLinkedin(cuenta, espejo("linkedin", cuenta, otras));
  const ofertas = bruto.elements.map((e) => ({
    externalId: e.externalJobPostingId,
    titulo: e.title,
    departamento: null,
    ubicacion: e.location,
    descripcion: e.description,
    url: e.companyApplyUrl,
  }));
  return { plataforma, cuenta, modo: "simulado", total: ofertas.length, error: null, ofertas };
}

// Same title once gender markers are dropped: "Desarrollador/a", "(d/f/m)", "(m/w/d)", "(h/m)"…
const claveOferta = (o: OfertaImportada) =>
  normalizarSlug(
    o.titulo
      .replace(/\/(a|as|o|os|e|es)\b/gi, "")
      .replace(/\(\s*[a-z]{1,2}(\s*[/|,]\s*[a-z]{1,2}){1,3}\s*\)/gi, "")
      .replace(/\b[a-z]{1,2}(\/[a-z]{1,2}){1,3}\b/gi, ""),
  );

/** Joins the same posting found on several platforms into one, keeping the richest description. */
export function agrupar(resultados: ResultadoPlataforma[]): OfertaAgrupada[] {
  const grupos = new Map<string, OfertaAgrupada>();
  for (const r of resultados)
    for (const o of r.ofertas) {
      const k = claveOferta(o);
      const pub = { plataforma: r.plataforma, url: o.url, simulado: r.modo === "simulado" };
      // Only postings from different platforms are joined: two on the same board are two openings.
      let n = 0;
      while (grupos.get(n ? `${k}~${n}` : k)?.publicadaEn.some((p) => p.plataforma === r.plataforma)) n++;
      const clave = n ? `${k}~${n}` : k;
      const g = grupos.get(clave);
      if (!g) {
        grupos.set(clave, { ...o, externalId: clave, publicadaEn: [pub] });
        continue;
      }
      g.publicadaEn.push(pub);
      if (o.descripcion.length > g.descripcion.length) g.descripcion = o.descripcion;
      g.departamento ??= o.departamento;
      g.ubicacion ??= o.ubicacion;
      g.url ??= o.url;
    }
  return [...grupos.values()];
}

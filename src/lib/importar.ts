// Read a company's open positions from its public job board. Every source here is public and needs no key:
// only postings that are already published. Candidates need the customer's API key or a partnership.
import { XMLParser } from "fast-xml-parser";
import type { OfertaImportada } from "./posiciones";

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
    throw new ErrorImportacion("Escribe solo el nombre de la cuenta o la dirección de tu página de empleo.");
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
      headers: { accept: como === "json" ? "application/json" : "application/xml,text/xml,*/*", "user-agent": "FastCheck/0.1" },
      signal: AbortSignal.timeout(12000),
      cache: "no-store",
    });
  } catch {
    throw new ErrorImportacion("No hemos podido conectar con la plataforma. Prueba otra vez en un momento.");
  }
  if (r.status === 404) throw new ErrorImportacion("No hay ninguna página de empleo con ese nombre.");
  if (!r.ok) throw new ErrorImportacion(`La plataforma ha respondido con un error (${r.status}).`);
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
      throw ultimo ?? new ErrorImportacion("Esta cuenta de Personio no publica su página de empleo en XML.");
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
          p.occupation && `Ocupación: ${String(p.occupation).replace(/_/g, " ")}`,
          p.schedule && `Jornada: ${p.schedule}`,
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
          ubicacion: j.location?.remote ? "Remoto" : ubicacion(j.location?.city, j.location?.country),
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
      ubicacion: j.remote ? "Remoto" : ubicacion(j.location || j.city, j.location ? null : j.country),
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

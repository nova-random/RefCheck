// One connector per ATS or job board. The simulated responses copy each API's documented shape (field
// names, nesting, envelopes) call by call; the values come from network people. Field names and flows
// were checked against each platform's official docs on 2026-12-12.
import { normalizar } from "../data";
import type { Posicion } from "../positions";
import type { Aspirante } from "./simulation";
import type { Conector, Inscrito } from "./types";

// —— helpers ——

function h(s: string): number {
  let x = 2166136261;
  for (const c of s) x = Math.imul(x ^ c.charCodeAt(0), 16777619) >>> 0;
  return x;
}
const hex = (n: number, largo: number) => Array.from({ length: Math.ceil(largo / 8) }, (_, i) => h(`${n}:${i}`).toString(16).padStart(8, "0")).join("").slice(0, largo);
const uuid = (n: number) => {
  const x = hex(n, 32);
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-4${x.slice(13, 16)}-8${x.slice(17, 20)}-${x.slice(20, 32)}`;
};
const iso = (d: Date) => d.toISOString().replace(/\.\d{3}Z$/, ".000Z");
const dia = (d: Date) => d.toISOString().slice(0, 10);
const partes = (a: Aspirante) => {
  const [nombre, ...resto] = a.persona.nombre_ficticio.split(" ");
  return { nombre, apellidos: resto.join(" ") };
};
const fichero = (a: Aspirante) => `CV_${partes(a).nombre}_${partes(a).apellidos.replace(/\W/g, "")}.pdf`;
const empresaActual = (a: Aspirante) => a.cv.claims.experiencias.at(-1)?.empresa ?? null;
const idJob = (pos: Posicion, n = 7) => String(h(pos.id) % 10 ** n).padStart(n, "4");
const titulo = (pos: Posicion) => pos.titulo;

/** Job matching by title, for real calls: the position was usually imported from the same ATS. */
const mismoPuesto = (a: string, b: string) => {
  const k = (s: string) => normalizar(s).replace(/\/a\b|\(.*?\)/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  return k(a) === k(b) || k(a).includes(k(b)) || k(b).includes(k(a));
};

async function pedir(url: string, init: RequestInit & { json?: unknown } = {}): Promise<unknown> {
  const { json, ...resto } = init;
  const r = await fetch(url, {
    ...resto,
    ...(json !== undefined ? { method: "POST", body: JSON.stringify(json) } : {}),
    headers: { accept: "application/json", ...(json !== undefined ? { "content-type": "application/json" } : {}), ...resto.headers },
    signal: AbortSignal.timeout(15000),
    cache: "no-store",
  });
  if (r.status === 401 || r.status === 403) throw new Error(`La clave no tiene acceso (${r.status}). Revisa sus permisos.`);
  if (!r.ok) throw new Error(`La API ha respondido con un error (${r.status}).`);
  return r.json();
}
/** The response of one call in a call-keyed raw response ("GET /v3/applications?…" → body). */
const llamada = <T,>(b: unknown, prefijo: string): T => {
  const e = Object.entries(b as Record<string, unknown>).find(([k]) => k.startsWith(prefijo));
  if (!e) throw new Error(`Falta la respuesta de ${prefijo}.`);
  return e[1] as T;
};
const basic = (usuario: string, clave = "") => `Basic ${Buffer.from(`${usuario}:${clave}`).toString("base64")}`;

const FASES: Record<Aspirante["fase"], { es: string; en: string }> = {
  nuevo: { es: "Nuevo", en: "Application Review" },
  cribado: { es: "Cribado", en: "Phone Screen" },
  entrevista: { es: "Entrevista", en: "Technical Interview" },
};

// —— Greenhouse Harvest v3 ——

type GhApp = { id: number; candidate_id: number; job_id: number; stage_name: string; created_at: string; location_address: string | null; status: string };
type GhCand = { id: number; first_name: string; last_name: string; company: string | null; title: string | null; email_addresses: { value: string }[] };
type GhAtt = { application_id: number; filename: string; url: string; type: string };

const greenhouse: Conector = {
  id: "greenhouse",
  nombre: "Greenhouse",
  acceso: "clave",
  variables: ["GREENHOUSE_CLIENT_ID", "GREENHOUSE_CLIENT_SECRET"],
  docs: "https://harvestdocs.greenhouse.io/reference/get_v3-applications",
  comoConectar: "Un admin crea credenciales «Harvest V3 (OAuth)» en Configure › API Credentials con permisos de lectura de jobs, applications, candidates y attachments.",
  peticion: (pos) => ({ metodo: "GET", url: `https://harvest.greenhouse.io/v3/applications?job_ids=${idJob(pos)}`, auth: "Bearer (OAuth client credentials en auth.greenhouse.io/token)" }),
  idSimulado: (a) => String(900000 + (a.semilla % 99999)),
  simular(pos, as) {
    const job = Number(idJob(pos));
    const aplicaciones: GhApp[] = as.map((a) => ({
      id: 900000 + (a.semilla % 99999),
      referrer_id: null,
      source_id: 7,
      recruiter_id: 3301,
      prospect: false,
      rejected_at: null,
      created_at: iso(a.aplicado),
      updated_at: iso(a.aplicado),
      candidate_id: 600000 + (a.semilla % 99999),
      job_id: job,
      job_post_id: job + 3300000,
      status: "in_process",
      stage_name: FASES[a.fase].en,
      location_address: a.persona.ciudad,
      custom_fields: {},
      answers: [{ question: "¿Tienes permiso de trabajo en la UE?", answer: "Sí" }],
    }));
    const candidatos: GhCand[] = as.map((a) => ({
      id: 600000 + (a.semilla % 99999),
      first_name: partes(a).nombre,
      last_name: partes(a).apellidos,
      preferred_name: null,
      company: empresaActual(a),
      title: a.persona.rol_actual,
      created_at: iso(a.aplicado),
      can_email: true,
      tags: [],
      phone_numbers: [{ value: a.telefono, type: "mobile" }],
      email_addresses: [{ value: a.email, type: "personal" }],
      addresses: [{ value: a.persona.ciudad, type: "home" }],
    }));
    const adjuntos: GhAtt[] = as.map((a) => ({
      id: 3300000 + (a.semilla % 99999),
      application_id: 900000 + (a.semilla % 99999),
      candidate_id: 600000 + (a.semilla % 99999),
      created_at: iso(a.aplicado),
      type: "resume",
      filename: fichero(a),
      url: `https://grnhse-prod.s3.amazonaws.com/attachments/${3300000 + (a.semilla % 99999)}/${fichero(a)}?X-Amz-Expires=604800&X-Amz-Signature=${hex(a.semilla, 16)}`,
    }));
    const ids = aplicaciones.map((x) => x.id).join(",");
    return {
      [`GET /v3/applications?job_ids=${job}`]: aplicaciones,
      [`GET /v3/candidates?ids=${candidatos.map((c) => c.id).join(",")}`]: candidatos,
      [`GET /v3/attachments?application_ids=${ids}&type=resume`]: adjuntos,
    };
  },
  normalizar(b) {
    const aplicaciones = llamada<GhApp[]>(b, "GET /v3/applications");
    const candidatos = aplicaciones.length ? llamada<GhCand[]>(b, "GET /v3/candidates") : [];
    const adjuntos = aplicaciones.length ? llamada<GhAtt[]>(b, "GET /v3/attachments") : [];
    return aplicaciones.map((app): Inscrito => {
      const c = candidatos.find((k) => k.id === app.candidate_id);
      const cv = adjuntos.find((k) => k.application_id === app.id && k.type === "resume");
      return {
        externalId: String(app.id),
        nombre: c ? `${c.first_name} ${c.last_name}` : `Candidato ${app.candidate_id}`,
        email: c?.email_addresses[0]?.value ?? null,
        titular: [c?.title, c?.company].filter(Boolean).join(" en ") || null,
        ciudad: app.location_address,
        fase: app.stage_name,
        aplicado: app.created_at,
        cv: cv ? { url: cv.url, nombre: cv.filename } : null,
      };
    });
  },
  async real(pos, env) {
    const tok = (await pedir("https://auth.greenhouse.io/token", {
      method: "POST",
      headers: { authorization: basic(env.GREENHOUSE_CLIENT_ID, env.GREENHOUSE_CLIENT_SECRET), "content-type": "application/x-www-form-urlencoded" },
      body: "grant_type=client_credentials",
    })) as { access_token: string };
    const auth = { authorization: `Bearer ${tok.access_token}` };
    const base = "https://harvest.greenhouse.io/v3";
    const jobs = (await pedir(`${base}/jobs?status=open&per_page=500`, { headers: auth })) as { id: number; name: string }[];
    const job = jobs.find((j) => mismoPuesto(j.name, titulo(pos)));
    if (!job) throw new Error(`No hay ningún job abierto en Greenhouse llamado «${titulo(pos)}».`);
    const q1 = `applications?job_ids=${job.id}&status=active&per_page=100`;
    const aplicaciones = (await pedir(`${base}/${q1}`, { headers: auth })) as GhApp[];
    if (!aplicaciones.length) return { [`GET /v3/${q1}`]: aplicaciones };
    const q2 = `candidates?ids=${aplicaciones.map((a) => a.candidate_id).join(",")}`;
    const q3 = `attachments?application_ids=${aplicaciones.map((a) => a.id).join(",")}&type=resume`;
    return {
      [`GET /v3/${q1}`]: aplicaciones,
      [`GET /v3/${q2}`]: await pedir(`${base}/${q2}`, { headers: auth }),
      [`GET /v3/${q3}`]: await pedir(`${base}/${q3}`, { headers: auth }),
    };
  },
};

// —— Lever v1 ——

type LvOpp = { id: string; name: string; headline: string; location: string | null; emails: string[]; createdAt: number; stage: string | { text: string } };
type LvRes = { id: string; file: { name: string; downloadUrl: string } };
type LvOpps = { data: LvOpp[]; hasNext: boolean };
type LvResumes = Record<string, { data: LvRes[] }>;

const lever: Conector = {
  id: "lever",
  nombre: "Lever",
  acceso: "clave",
  variables: ["LEVER_API_KEY"],
  docs: "https://hire.lever.co/developer/documentation#list-all-opportunities",
  comoConectar: "Un admin crea una clave en Settings › Integrations and API › API Credentials con lectura de opportunities y resumes.",
  cabecerasCv: (env) => ({ authorization: basic(env.LEVER_API_KEY) }),
  peticion: (pos) => ({ metodo: "GET", url: `https://api.lever.co/v1/opportunities?posting_id=${uuid(h(pos.id))}&expand=stage`, auth: "Basic (la clave como usuario)" }),
  idSimulado: (a) => uuid(a.semilla),
  simular(pos, as) {
    const data: LvOpp[] = as.map((a) => ({
      id: uuid(a.semilla),
      name: a.persona.nombre_ficticio,
      headline: [...new Set(a.cv.claims.experiencias.map((e) => e.empresa))].slice(-2).reverse().join(", "),
      contact: uuid(a.semilla + 1),
      emails: [a.email],
      phones: [{ value: a.telefono }],
      location: a.persona.ciudad,
      createdAt: a.aplicado.getTime(),
      updatedAt: a.aplicado.getTime(),
      archivedAt: null,
      stage: { id: uuid(h(a.fase)), text: FASES[a.fase].en },
      tags: [],
      sources: ["Job site"],
      origin: "applied",
      applications: [uuid(a.semilla + 2)],
      urls: { show: `https://hire.lever.co/candidates/${uuid(a.semilla)}` },
      isAnonymized: false,
    }));
    const resumes = Object.fromEntries(
      as.map((a) => [
        uuid(a.semilla),
        {
          data: [
            {
              id: uuid(a.semilla + 3),
              createdAt: a.aplicado.getTime(),
              file: { name: fichero(a), ext: "pdf", downloadUrl: `https://hire.lever.co/candidates/${uuid(a.semilla)}/resumes/${uuid(a.semilla + 3)}/download`, status: "processed" },
              parsedData: {
                positions: a.cv.claims.experiencias.map((e) => ({ org: e.empresa, title: e.puesto, location: e.ciudad, start: e.inicio, end: e.fin })),
              },
            },
          ],
          hasNext: false,
        },
      ]),
    );
    return {
      [`GET /v1/opportunities?posting_id=${uuid(h(pos.id))}&expand=stage`]: { data, hasNext: false },
      "GET /v1/opportunities/:id/resumes": resumes,
    };
  },
  normalizar(b) {
    const resumes = llamada<LvResumes>(b, "GET /v1/opportunities/:id/resumes");
    return llamada<LvOpps>(b, "GET /v1/opportunities?").data.map((o): Inscrito => {
      const r = resumes[o.id]?.data[0];
      return {
        externalId: o.id,
        nombre: o.name,
        email: o.emails[0] ?? null,
        titular: o.headline || null,
        ciudad: o.location,
        fase: typeof o.stage === "string" ? o.stage : o.stage.text,
        aplicado: new Date(o.createdAt).toISOString(),
        // The file comes through the API with the same key, not from the hire.lever.co link.
        cv: r ? { url: `https://api.lever.co/v1/opportunities/${o.id}/resumes/${r.id}/download`, nombre: r.file.name } : null,
      };
    });
  },
  async real(pos, env) {
    const auth = { authorization: basic(env.LEVER_API_KEY) };
    const base = "https://api.lever.co/v1";
    const postings = (await pedir(`${base}/postings?state=published&limit=100`, { headers: auth })) as { data: { id: string; text: string }[] };
    const p = postings.data.find((x) => mismoPuesto(x.text, titulo(pos)));
    if (!p) throw new Error(`No hay ninguna oferta publicada en Lever llamada «${titulo(pos)}».`);
    const q = `opportunities?posting_id=${p.id}&expand=stage&limit=100`;
    const oportunidades = (await pedir(`${base}/${q}`, { headers: auth })) as LvOpps;
    const resumes: LvResumes = {};
    for (const o of oportunidades.data) resumes[o.id] = (await pedir(`${base}/opportunities/${o.id}/resumes`, { headers: auth })) as { data: LvRes[] };
    return { [`GET /v1/${q}`]: oportunidades, "GET /v1/opportunities/:id/resumes": resumes };
  },
};

// —— Ashby ——

type AsApp = { id: string; createdAt: string; candidate: { id: string; name: string; primaryEmailAddress: { value: string } | null }; currentInterviewStage: { title: string } | null };
type AsApps = { results: AsApp[] };
type AsCands = Record<string, { results: { id: string; resumeFileHandle: { name: string; handle: string } | null; location?: { locationSummary?: string } | null } }>;
type AsFiles = Record<string, { results: { url: string } }>;

const ashby: Conector = {
  id: "ashby",
  nombre: "Ashby",
  acceso: "clave",
  variables: ["ASHBY_API_KEY"],
  docs: "https://developers.ashbyhq.com/reference/applicationlist",
  comoConectar: "Un admin crea una clave en Admin › Integrations › API Keys con los permisos jobsRead y candidatesRead.",
  peticion: (pos) => ({ metodo: "POST", url: `https://api.ashbyhq.com/application.list {"jobId":"${uuid(h(pos.id))}"}`, auth: "Basic (la clave como usuario)" }),
  idSimulado: (a) => uuid(a.semilla),
  simular(pos, as) {
    const results: AsApp[] = as.map((a) => ({
      id: uuid(a.semilla),
      createdAt: iso(a.aplicado),
      updatedAt: iso(a.aplicado),
      status: "Active",
      customFields: [],
      candidate: { id: uuid(a.semilla + 1), name: a.persona.nombre_ficticio, primaryEmailAddress: { value: a.email, type: "Personal", isPrimary: true }, primaryPhoneNumber: null },
      currentInterviewStage: { id: uuid(h(a.fase)), title: FASES[a.fase].en, type: a.fase === "nuevo" ? "PreInterviewScreen" : "Active", orderInInterviewPlan: a.fase === "nuevo" ? 1 : 3 },
      source: null,
      archivedAt: null,
      job: { id: uuid(h(pos.id)), title: pos.titulo },
      hiringTeam: [],
    }));
    const candidatos = Object.fromEntries(
      as.map((a) => [
        uuid(a.semilla + 1),
        {
          success: true,
          results: {
            id: uuid(a.semilla + 1),
            name: a.persona.nombre_ficticio,
            primaryEmailAddress: { value: a.email, type: "Personal", isPrimary: true },
            resumeFileHandle: { id: uuid(a.semilla + 4), name: fichero(a), handle: Buffer.from(`file:${a.semilla}`).toString("base64") },
            timezone: "Europe/Madrid",
          },
        },
      ]),
    );
    const ficheros = Object.fromEntries(
      as.map((a) => [
        Buffer.from(`file:${a.semilla}`).toString("base64"),
        { success: true, results: { url: `https://s3.amazonaws.com/ashby-prod-files/${hex(a.semilla, 12)}/${fichero(a)}?X-Amz-Signature=${hex(a.semilla, 16)}`, fileCategory: null } },
      ]),
    );
    const aplicaciones = { success: true, results, moreDataAvailable: false, syncToken: hex(h(pos.id), 12) };
    return { "POST /application.list": aplicaciones, "POST /candidate.info": candidatos, "POST /file.info": ficheros };
  },
  normalizar(b) {
    const candidatos = llamada<AsCands>(b, "POST /candidate.info");
    const ficheros = llamada<AsFiles>(b, "POST /file.info");
    return llamada<AsApps>(b, "POST /application.list").results.map((app): Inscrito => {
      const c = candidatos[app.candidate.id]?.results;
      const f = c?.resumeFileHandle ? ficheros[c.resumeFileHandle.handle]?.results : null;
      return {
        externalId: app.id,
        nombre: app.candidate.name,
        email: app.candidate.primaryEmailAddress?.value ?? null,
        titular: null,
        ciudad: c?.location?.locationSummary ?? null,
        fase: app.currentInterviewStage?.title ?? null,
        aplicado: app.createdAt,
        cv: f ? { url: f.url, nombre: c!.resumeFileHandle!.name } : null,
      };
    });
  },
  async real(pos, env) {
    const headers = { authorization: basic(env.ASHBY_API_KEY), accept: "application/json; version=1" };
    const api = (metodo: string, json: unknown) => pedir(`https://api.ashbyhq.com/${metodo}`, { headers, json });
    const jobs = (await api("job.list", { status: ["Open"], limit: 100 })) as { results: { id: string; title: string }[] };
    const job = jobs.results.find((j) => mismoPuesto(j.title, titulo(pos)));
    if (!job) throw new Error(`No hay ningún job abierto en Ashby llamado «${titulo(pos)}».`);
    const aplicaciones = (await api("application.list", { jobId: job.id, status: "Active", limit: 100 })) as AsApps;
    const candidatos: AsCands = {};
    const ficheros: AsFiles = {};
    for (const app of aplicaciones.results) {
      const c = (await api("candidate.info", { id: app.candidate.id })) as AsCands[string];
      candidatos[app.candidate.id] = c;
      const handle = c.results.resumeFileHandle?.handle;
      if (handle) ficheros[handle] = (await api("file.info", { fileHandle: handle })) as AsFiles[string];
    }
    return { "POST /application.list": aplicaciones, "POST /candidate.info": candidatos, "POST /file.info": ficheros };
  },
};

// —— Simulated only: each needs the customer's key (or a partner agreement) and is shaped as documented ——

const teamtailor: Conector = {
  id: "teamtailor",
  nombre: "Teamtailor",
  acceso: "clave",
  variables: ["TEAMTAILOR_API_KEY"],
  docs: "https://docs.teamtailor.com/",
  comoConectar: "Un admin crea una clave «Admin» con permiso de lectura en Settings › Integrations › API keys.",
  peticion: (pos) => ({ metodo: "GET", url: `https://api.teamtailor.com/v1/jobs/${idJob(pos, 4)}/candidates?page[size]=30`, auth: "Token token=… y X-Api-Version: 20240904" }),
  idSimulado: (a) => String(4500000 + (a.semilla % 99999)),
  simular(pos, as) {
    return {
      data: as.map((a) => ({
        id: String(4500000 + (a.semilla % 99999)),
        type: "candidates",
        attributes: {
          "first-name": partes(a).nombre,
          "last-name": partes(a).apellidos,
          email: a.email,
          phone: a.telefono.replace(/ /g, ""),
          city: a.persona.ciudad,
          "country-code": "ES",
          pitch: a.persona.rol_actual,
          "created-at": iso(a.aplicado),
          resume: `https://teamtailor-production.s3.eu-west-1.amazonaws.com/uploads/resume/${4500000 + (a.semilla % 99999)}/${fichero(a)}?X-Amz-Expires=300&X-Amz-Signature=${hex(a.semilla, 16)}`,
          "original-resume": null,
          "resume-summary": null,
          "referring-site": "LinkedIn",
          tags: [],
        },
        relationships: { "job-applications": { links: { related: `https://api.teamtailor.com/v1/candidates/${4500000 + (a.semilla % 99999)}/job-applications` } } },
      })),
      meta: { "record-count": as.length, "page-count": 1 },
      links: { first: `https://api.teamtailor.com/v1/jobs/${idJob(pos, 4)}/candidates?page[size]=30` },
    };
  },
  normalizar(b) {
    const x = b as { data: { id: string; attributes: Record<string, string | null> }[] };
    return x.data.map((c) => ({
      externalId: c.id,
      nombre: `${c.attributes["first-name"]} ${c.attributes["last-name"]}`,
      email: c.attributes.email,
      titular: c.attributes.pitch,
      ciudad: c.attributes.city,
      fase: null,
      aplicado: c.attributes["created-at"],
      cv: c.attributes.resume ? { url: c.attributes.resume, nombre: null } : null,
    }));
  },
};

const recruitee: Conector = {
  id: "recruitee",
  nombre: "Recruitee",
  acceso: "clave",
  variables: ["RECRUITEE_COMPANY_ID", "RECRUITEE_API_TOKEN"],
  docs: "https://apidocs.recruitee.com/",
  comoConectar: "Cada persona crea un token en Settings › Apps and plugins › Personal API tokens; ahí aparece también el company_id.",
  peticion: (pos) => ({ metodo: "GET", url: `https://api.recruitee.com/c/88123/candidates?offer_id=${idJob(pos, 6)}`, auth: "Bearer (token personal)" }),
  idSimulado: (a) => String(1711000 + (a.semilla % 99999)),
  simular(pos, as) {
    const id = (a: Aspirante) => 1711000 + (a.semilla % 99999);
    return {
      [`GET /c/88123/candidates?offer_id=${idJob(pos, 6)}`]: {
        references: [{ id: Number(idJob(pos, 6)), type: "Offer", status: "published", title: pos.titulo, location: pos.ubicacion, kind: "job" }],
        candidates: as.map((a) => ({
          id: id(a),
          name: a.persona.nombre_ficticio,
          title: a.persona.rol_actual,
          emails: [a.email],
          phones: [a.telefono],
          source: "career_site",
          created_at: iso(a.aplicado),
          placements: [{ offer_id: Number(idJob(pos, 6)), stage_id: 2216720 + Object.keys(FASES).indexOf(a.fase) }],
        })),
        generated_at: "2026-12-12T10:00:00.000000Z",
      },
      "GET /c/88123/candidates/:id": Object.fromEntries(
        as.map((a) => [
          id(a),
          {
            candidate: {
              id: id(a),
              name: a.persona.nombre_ficticio,
              cv_processing_status: "ok",
              cv_url: `https://recruitee-main.s3.eu-central-1.amazonaws.com/candidates/${id(a)}/pdf_cv_${Math.floor(a.aplicado.getTime() / 1000)}.pdf`,
              cv_original_url: `https://recruitee-main.s3.eu-central-1.amazonaws.com/candidates/${id(a)}/cv_${Math.floor(a.aplicado.getTime() / 1000)}.pdf`,
            },
          },
        ]),
      ),
    };
  },
  normalizar(b) {
    const x = b as Record<string, unknown>;
    const lista = Object.entries(x).find(([k]) => k.includes("candidates?"))![1] as { candidates: { id: number; name: string; title: string | null; emails: string[]; created_at: string }[] };
    const detalle = x["GET /c/88123/candidates/:id"] as Record<string, { candidate: { cv_url: string | null } }>;
    return lista.candidates.map((c) => ({
      externalId: String(c.id),
      nombre: c.name,
      email: c.emails[0] ?? null,
      titular: c.title,
      ciudad: null,
      fase: null,
      aplicado: c.created_at,
      cv: detalle[c.id]?.candidate.cv_url ? { url: detalle[c.id].candidate.cv_url!, nombre: null } : null,
    }));
  },
};

const factorial: Conector = {
  id: "factorial",
  nombre: "Factorial",
  acceso: "clave",
  variables: ["FACTORIAL_API_KEY"],
  docs: "https://apidoc.factorialhr.com/reference/get_api-2026-10-01-resources-ats-applications",
  comoConectar: "Un admin crea una clave en Settings › API Keys (se muestra una sola vez).",
  peticion: (pos) => ({ metodo: "GET", url: `https://api.factorialhr.com/api/2026-10-01/resources/ats/applications?ats_job_posting_id=${idJob(pos, 3)}`, auth: "x-api-key" }),
  idSimulado: (a) => String(50000 + (a.semilla % 9999)),
  simular(pos, as) {
    const cand = (a: Aspirante) => String(31000 + (a.semilla % 9999));
    return {
      [`GET /api/2026-10-01/resources/ats/applications?ats_job_posting_id=${idJob(pos, 3)}`]: {
        data: as.map((a) => ({
          id: String(50000 + (a.semilla % 9999)),
          ats_job_posting_id: idJob(pos, 3),
          ats_candidate_id: cand(a),
          phone: a.telefono.replace(/\D/g, ""),
          qualified: a.fase !== "nuevo",
          ats_application_phase_id: String(1 + Object.keys(FASES).indexOf(a.fase)),
          created_at: iso(a.aplicado),
          cover_letter: null,
          cv: { filename: fichero(a), url: `https://api.factorialhr.com/rails/active_storage/blobs/redirect/${Buffer.from(`blob:${a.semilla}`).toString("base64")}/${fichero(a)}`, byte_size: 90000 + (a.semilla % 90000), content_type: "application/pdf", created_at: iso(a.aplicado) },
          medium: "linkedin",
        })),
        meta: { has_next_page: false, has_previous_page: false, limit: 100, total: as.length },
      },
      "GET /api/2026-10-01/resources/ats/candidates/:id": Object.fromEntries(
        as.map((a) => [cand(a), { id: cand(a), first_name: partes(a).nombre, last_name: partes(a).apellidos, full_name: a.persona.nombre_ficticio, email: a.email }]),
      ),
    };
  },
  normalizar(b) {
    const x = b as Record<string, unknown>;
    const lista = Object.entries(x).find(([k]) => k.includes("applications?"))![1] as {
      data: { id: string; ats_candidate_id: string; created_at: string; ats_application_phase_id: string; cv: { filename: string; url: string } | null }[];
    };
    const cands = x["GET /api/2026-10-01/resources/ats/candidates/:id"] as Record<string, { full_name: string; email: string }>;
    return lista.data.map((app) => ({
      externalId: app.id,
      nombre: cands[app.ats_candidate_id]?.full_name ?? `Candidato ${app.ats_candidate_id}`,
      email: cands[app.ats_candidate_id]?.email ?? null,
      titular: null,
      ciudad: null,
      fase: `Fase ${app.ats_application_phase_id}`,
      aplicado: app.created_at,
      cv: app.cv ? { url: app.cv.url, nombre: app.cv.filename } : null,
    }));
  },
};

const workable: Conector = {
  id: "workable",
  nombre: "Workable",
  acceso: "clave",
  variables: ["WORKABLE_SUBDOMAIN", "WORKABLE_TOKEN"],
  docs: "https://workable.readme.io/reference/job-candidates-index",
  comoConectar: "Crea un token en Integrations › «Generate new token» con los permisos r_jobs y r_candidates.",
  peticion: (pos) => ({ metodo: "GET", url: `https://tuempresa.workable.com/spi/v3/candidates?shortcode=${shortcode(pos)}`, auth: "Bearer (token de la cuenta)" }),
  idSimulado: (a) => hex(a.semilla, 7),
  simular(pos, as) {
    return {
      [`GET /spi/v3/candidates?shortcode=${shortcode(pos)}`]: {
        candidates: as.map((a) => ({
          id: hex(a.semilla, 7),
          name: a.persona.nombre_ficticio,
          firstname: partes(a).nombre,
          lastname: partes(a).apellidos,
          headline: a.persona.rol_actual,
          job: { shortcode: shortcode(pos), title: pos.titulo },
          stage: FASES[a.fase].en === "Application Review" ? "Applied" : FASES[a.fase].en,
          disqualified: false,
          sourced: false,
          email: a.email,
          domain: "linkedin.com",
          created_at: a.aplicado.toISOString().replace(/\.\d{3}/, ""),
        })),
        paging: {},
      },
      "GET /spi/v3/candidates/:id": Object.fromEntries(
        as.map((a) => [
          hex(a.semilla, 7),
          {
            candidate: {
              id: hex(a.semilla, 7),
              summary: null,
              location: { city: a.persona.ciudad, country_code: "ES" },
              resume_url: `https://workable-prod.s3.amazonaws.com/resumes/${hex(a.semilla, 7)}/${fichero(a)}?X-Amz-Expires=60000&X-Amz-Signature=${hex(a.semilla, 16)}`,
            },
          },
        ]),
      ),
    };
  },
  normalizar(b) {
    const x = b as Record<string, unknown>;
    const lista = Object.entries(x).find(([k]) => k.includes("candidates?"))![1] as {
      candidates: { id: string; name: string; headline: string | null; email: string | null; stage: string; created_at: string }[];
    };
    const det = x["GET /spi/v3/candidates/:id"] as Record<string, { candidate: { resume_url: string | null; location?: { city?: string } } }>;
    return lista.candidates.map((c) => ({
      externalId: c.id,
      nombre: c.name,
      email: c.email,
      titular: c.headline,
      ciudad: det[c.id]?.candidate.location?.city ?? null,
      fase: c.stage,
      aplicado: c.created_at,
      cv: det[c.id]?.candidate.resume_url ? { url: det[c.id].candidate.resume_url!, nombre: null } : null,
    }));
  },
};
function shortcode(pos: Posicion) {
  return `DERP${idJob(pos, 4)}`;
}

const personio: Conector = {
  id: "personio",
  nombre: "Personio",
  acceso: "clave",
  variables: ["PERSONIO_CLIENT_ID", "PERSONIO_CLIENT_SECRET"],
  docs: "https://developer.personio.de/reference/get_v2-recruiting-applications",
  comoConectar:
    "Un admin crea una integración propia (client id y secret) con el permiso personio:recruiting:read. Ojo: la API de Personio no deja descargar los CV, solo subirlos.",
  peticion: () => ({ metodo: "GET", url: "https://api.personio.de/v2/recruiting/applications?limit=100", auth: "Bearer (OAuth client credentials en /v2/auth/token)" }),
  idSimulado: (a) => String(8812000 + (a.semilla % 99999)),
  simular(pos, as) {
    const job = { id: idJob(pos, 6), name: pos.titulo, category: { id: "13415", name: pos.departamento ?? "General" }, department: { id: "321", name: pos.departamento ?? "General" } };
    const tipo: Record<Aspirante["fase"], string> = { nuevo: "new", cribado: "screening", entrevista: "interviews" };
    return {
      "GET /v2/recruiting/applications?limit=100": {
        // The API has no job filter: the connector keeps the applications whose job.id is this position's.
        _data: as.map((a) => ({
          id: String(8812000 + (a.semilla % 99999)),
          company: { id: "10567" },
          candidate: { id: String(5520000 + (a.semilla % 99999)), first_name: partes(a).nombre, last_name: partes(a).apellidos, email: a.email },
          job,
          current_stage: { kind: "system", type: tipo[a.fase] },
          application_date: dia(a.aplicado),
          channel: { id: "234098", name: "LinkedIn" },
          is_anonymized: false,
          created_at: { "date-time": a.aplicado.toISOString().replace(/\.\d{3}/, ""), timezone: "Europe/Madrid" },
        })),
        _meta: { links: { self: { href: "https://api.personio.de/v2/recruiting/applications?limit=100" } } },
      },
      "GET /v2/recruiting/candidates/:id": Object.fromEntries(
        as.map((a) => [String(5520000 + (a.semilla % 99999)), { id: String(5520000 + (a.semilla % 99999)), first_name: partes(a).nombre, last_name: partes(a).apellidos, location: a.persona.ciudad }]),
      ),
    };
  },
  normalizar(b) {
    const x = b as Record<string, unknown>;
    const lista = x["GET /v2/recruiting/applications?limit=100"] as {
      _data: { id: string; candidate: { id: string; first_name: string; last_name: string; email: string }; current_stage: { type: string }; application_date: string }[];
    };
    const cands = x["GET /v2/recruiting/candidates/:id"] as Record<string, { location: string | null }>;
    return lista._data.map((app) => ({
      externalId: app.id,
      nombre: `${app.candidate.first_name} ${app.candidate.last_name}`,
      email: app.candidate.email,
      titular: null,
      ciudad: cands[app.candidate.id]?.location ?? null,
      fase: app.current_stage.type,
      aplicado: app.application_date,
      cv: null, // Personio's API can upload documents but not read them.
    }));
  },
};

// —— Job boards: they push each application to a webhook, and only for partners ——

const linkedin: Conector = {
  id: "linkedin",
  nombre: "LinkedIn",
  acceso: "partner",
  variables: [],
  docs: "https://learn.microsoft.com/en-us/linkedin/talent/apply-connect/receive-applications",
  comoConectar: "Con Apply Connect, LinkedIn envía cada candidatura a un webhook firmado; hace falta ser partner de LinkedIn Talent Solutions.",
  peticion: () => ({ metodo: "POST", url: "https://fastcheck.example/webhooks/linkedin (lo llama LinkedIn, una vez por candidatura)", auth: "X-LI-Signature: hmacsha256 del cuerpo" }),
  idSimulado: (a) => `urn:li:jobApplication:${7700000000 + (a.semilla % 99999999)}`,
  simular(pos, as) {
    return {
      webhooks: as.map((a) => ({
        type: "EXPORT_JOB_APPLICATION",
        externalJobId: `DERP-${idJob(pos, 4)}`,
        jobApplicationId: `urn:li:jobApplication:${7700000000 + (a.semilla % 99999999)}`,
        jobApplicant: `urn:li:person:${hex(a.semilla, 10)}`,
        appliedAt: a.aplicado.getTime(),
        questionResponses: {
          resumeQuestionResponses: { resumeQuestionAnswer: { mediaUrl: `https://www.linkedin.com/ambry/?x-li-ambry-ep=${hex(a.semilla, 24)}`, mediaUrn: `urn:li:media:${hex(a.semilla, 12)}` } },
          contactInformationQuestionResponses: {
            firstNameAnswer: { value: partes(a).nombre },
            lastNameAnswer: { value: partes(a).apellidos },
            emailAnswer: { value: a.email },
            locationAnswer: { locationCityAnswer: a.persona.ciudad, locationCountryAnswer: "ES" },
          },
          workQuestionResponses: {
            workExperienceQuestionSetResponses: a.cv.claims.experiencias.slice(-1).map((e) => ({ company: { value: e.empresa }, title: { value: e.puesto } })),
          },
        },
      })),
    };
  },
  normalizar(b) {
    type Wh = {
      jobApplicationId: string;
      appliedAt: number;
      questionResponses: {
        resumeQuestionResponses?: { resumeQuestionAnswer?: { mediaUrl?: string } };
        contactInformationQuestionResponses?: { firstNameAnswer?: { value: string }; lastNameAnswer?: { value: string }; emailAnswer?: { value: string }; locationAnswer?: { locationCityAnswer?: string } };
        workQuestionResponses?: { workExperienceQuestionSetResponses?: { company: { value: string }; title: { value: string } }[] };
      };
    };
    return ((b as { webhooks: Wh[] }).webhooks ?? []).map((w) => {
      const c = w.questionResponses.contactInformationQuestionResponses;
      const t = w.questionResponses.workQuestionResponses?.workExperienceQuestionSetResponses?.[0];
      const media = w.questionResponses.resumeQuestionResponses?.resumeQuestionAnswer?.mediaUrl;
      return {
        externalId: w.jobApplicationId,
        nombre: `${c?.firstNameAnswer?.value ?? ""} ${c?.lastNameAnswer?.value ?? ""}`.trim(),
        email: c?.emailAnswer?.value ?? null,
        titular: t ? `${t.title.value} en ${t.company.value}` : null,
        ciudad: c?.locationAnswer?.locationCityAnswer ?? null,
        fase: "Solicitud",
        aplicado: new Date(w.appliedAt).toISOString(),
        cv: media ? { url: media, nombre: null } : null,
      };
    });
  },
};

const infojobs: Conector = {
  id: "infojobs",
  nombre: "InfoJobs",
  acceso: "partner",
  variables: [],
  docs: "https://developer.infojobs.net/documentation/operation/soap-getOfferCurriculumsv3.xhtml",
  comoConectar: "Los CV de una oferta se leen con getOfferCurriculumsV3 (SOAP) o llegan por webhook; InfoJobs da las credenciales solo a partners.",
  peticion: (pos) => ({ metodo: "POST", url: `https://api.infojobs.net/soap/WSOfferCurriculumService getOfferCurriculumsV3(offerId=${hex(h(pos.id), 30)})`, auth: "WS-Security (client id y secret) + authnHeader del empleador" }),
  idSimulado: (a) => `app-${980000000 + (a.semilla % 9999999)}`,
  simular(pos, as) {
    return {
      offerId: hex(h(pos.id), 30),
      totalPages: 1,
      totalCurriculums: as.length,
      currentPage: 1,
      currentCurriculums: as.length,
      curriculums: as.map((a) => ({
        candidateId: uuid(a.semilla),
        curriculumId: uuid(a.semilla + 1),
        email: a.email,
        personalData: { name: partes(a).nombre, surname1: partes(a).apellidos, surname2: null, city: a.persona.ciudad, province: a.persona.ciudad === "Madrid" ? 33 : null, mobilePhone: a.telefono.replace(/^\+34 /, "") },
        experiences: a.cv.claims.experiencias.map((e, i) => ({
          id: a.semilla * 10 + i,
          title: e.puesto,
          company: e.empresa,
          startingDate: e.inicio ? `${e.inicio}-01T00:00:00.000Z` : null,
          currentlyWorking: !e.fin,
        })),
        cvtext: a.cv.texto.slice(0, 600),
        application: { id: `app-${980000000 + (a.semilla % 9999999)}`, date: iso(a.aplicado), coverletter: null, killerQuestions: [] },
        curriculumFileLink: `https://media.infojobs.net/cv/${uuid(a.semilla + 1)}.pdf?exp=${Math.floor(a.aplicado.getTime() / 1000) + 172800}&sig=${hex(a.semilla, 16)}`,
      })),
    };
  },
  normalizar(b) {
    const x = b as {
      curriculums: {
        email: string;
        personalData: { name: string; surname1: string; city: string | null };
        experiences: { title: string; company: string; currentlyWorking: boolean }[];
        application: { id: string; date: string };
        curriculumFileLink: string | null;
      }[];
    };
    return x.curriculums.map((c) => {
      const actual = c.experiences.find((e) => e.currentlyWorking) ?? c.experiences.at(-1);
      return {
        externalId: c.application.id,
        nombre: `${c.personalData.name} ${c.personalData.surname1}`,
        email: c.email,
        titular: actual ? `${actual.title} en ${actual.company}` : null,
        ciudad: c.personalData.city,
        fase: "Recibido",
        aplicado: c.application.date,
        cv: c.curriculumFileLink ? { url: c.curriculumFileLink, nombre: null } : null,
      };
    });
  },
};

const indeed: Conector = {
  id: "indeed",
  nombre: "Indeed",
  acceso: "partner",
  variables: [],
  docs: "https://docs.indeed.com/indeed-apply/application-data",
  comoConectar: "Con Indeed Apply, Indeed envía cada candidatura con el CV dentro a la URL que pones en la oferta; hace falta acuerdo con Indeed.",
  peticion: () => ({ metodo: "POST", url: "https://fastcheck.example/webhooks/indeed (lo llama Indeed, una vez por candidatura)", auth: "X-Indeed-Signature: HMAC-SHA1 del cuerpo" }),
  idSimulado: (a) => hex(a.semilla, 64),
  simular(pos, as) {
    return {
      webhooks: as.map((a) => ({
        id: hex(a.semilla, 64),
        appliedOnMillis: a.aplicado.getTime(),
        locale: "es_ES",
        job: { jobId: `DERP-${idJob(pos, 4)}`, jobTitle: pos.titulo, jobCompany: "Derporis", jobLocation: pos.ubicacion ?? "Madrid" },
        applicant: {
          fullName: a.persona.nombre_ficticio,
          firstName: partes(a).nombre,
          lastName: partes(a).apellidos,
          email: a.email,
          phoneNumber: a.telefono.replace(/ /g, ""),
          resume: { file: { id: hex(a.semilla + 9, 64), fileName: fichero(a), contentType: "application/pdf", data: "JVBERi0xLjQKJ… (el PDF en base64)" } },
          verified: true,
        },
        schemaVersion: "1.0",
      })),
    };
  },
  normalizar(b) {
    const x = b as {
      webhooks: { id: string; appliedOnMillis: number; applicant: { fullName: string; email: string; resume?: { file?: { fileName: string; data: string } } } }[];
    };
    return x.webhooks.map((w) => ({
      externalId: w.id,
      nombre: w.applicant.fullName,
      email: w.applicant.email,
      titular: null,
      ciudad: null,
      fase: "Solicitud",
      aplicado: new Date(w.appliedOnMillis).toISOString(),
      // The file arrives inside the webhook body, in base64; there is no URL to fetch.
      cv: w.applicant.resume?.file ? { base64: w.applicant.resume.file.data, nombre: w.applicant.resume.file.fileName } : null,
    }));
  },
};

export const CONECTORES: Conector[] = [greenhouse, lever, ashby, personio, teamtailor, recruitee, factorial, workable, linkedin, infojobs, indeed];
